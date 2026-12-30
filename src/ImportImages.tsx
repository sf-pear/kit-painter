import { drawingMaterial } from "./lists";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { GREY, baseAt } from "./paint/ramp";
import { Surface } from "./paint/surface";
import { commonGrey, fitLevels, greysOf, levelledRamp, type Levels } from "./paint/levels";
import { layerRamp } from "./lists";
import { USUAL_PARTS, pictureKey, toggled, withKeep, withPick, wornOf, type Doc, type Layer, type Part } from "./kit";
import { guessAll, partOfPlace, placeKey, pruned, remembered, settle, withOption, withPart, type Incoming, type Place } from "./import-names";
import type { Ask } from "./Ask";
import { LevelsPanel } from "./LevelsPanel";
import { COPY, materialName } from "./copy";

/** An image of the drop: how it looks on the canvas, small and grey, and where it goes. */
type LevelMode = "auto" | "raw" | "manual";
type Item = Incoming & { small: HTMLCanvasElement; /** The same with its own colours. */ own: HTMLCanvasElement; greys: Float64Array; width: number; height: number; place: Place | undefined; levels: Levels | undefined; levelMode: LevelMode };
/** What the window hands back: the kit with room for the files, and each file's picture key. */
export type Import = { doc: Doc; files: { file: File; key: string; /** Its colours are kept. */ keep: boolean }[] };
const SMALL = 200;

function autoLevelFor(draft: Doc, place: Place | undefined, greys: Float64Array): { levelMode: "auto" | "raw"; levels: Levels | undefined } {
  const layer = place && partOfPlace(draft, place)?.layers.find((l) => l.id === place.layerId);
  if (!layer || layer.keep || layer.mask) return { levelMode: "raw" as const, levels: undefined };
  const base = baseAt(drawingMaterial(draft, layer)), common = commonGrey(greys);
  if (common !== undefined && Math.abs(common - base * 255) > 8) {
    const fitted = fitLevels(greys, base);
    if (fitted) return { levelMode: "auto" as const, levels: fitted };
  }
  return { levelMode: "raw" as const, levels: undefined };
}

/** A small grey picture through a ramp; without one, in its own colours. */
function Shown({ item, ramp, className }: { item: Item; ramp: Uint8Array | undefined; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    const { width, height } = item.small, data = (ramp ? item.small : item.own).getContext("2d")!.getImageData(0, 0, width, height), d = data.data;
    if (ramp) for (let i = 0; i < d.length; i += 4) { const g = d[i]! * 4; d[i] = ramp[g]!; d[i + 1] = ramp[g + 1]!; d[i + 2] = ramp[g + 2]!; }
    ctx.putImageData(data, 0, 0);
  }, [item, ramp]);
  return <canvas ref={ref} className={className} width={item.small.width} height={item.small.height} />;
}

/**
 * Many images into the kit at once. Each file's category, option and layer are guessed from its name and shown in
 * a table shaped like the kit: options down, layers across. Pick an image, then a cell (or the lists on the left)
 * to put it elsewhere. Nothing in the kit changes until Import.
 */
export function ImportImages({ doc, files, drawn, filled, ask, done, close }: {
  doc: Doc;
  files: Incoming[];
  /** Whether the kit has a drawing under a key. */
  drawn: (key: string) => boolean;
  /** Whether there is anything on it. */
  filled: (key: string) => boolean;
  ask: Ask;
  done: (made: Import) => Promise<void>;
  close: () => void;
}) {
  /** The kit as it will be: with the categories and options made for the files. */
  const [draft, setDraft] = useState(doc);
  const [items, setItems] = useState<Item[]>();
  const [unread, setUnread] = useState(0);
  const [picked, setPicked] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    void (async () => {
      const read: Omit<Item, "place" | "levels" | "levelMode">[] = [];
      const w = Math.min(SMALL, doc.width), h = Math.max(1, Math.round((w * doc.height) / doc.width));
      for (const f of files) {
        const picture = await createImageBitmap(f.file).catch(() => undefined);
        if (!live) return;
        if (!picture) continue;
        const s = new Surface(w, h), own = new Surface(w, h);
        s.bringIn(picture, picture.width, picture.height);
        own.bringIn(picture, picture.width, picture.height, true);
        read.push({ ...f, small: s.canvas, own: own.canvas, greys: greysOf(s.snapshot()), width: picture.width, height: picture.height });
        picture.close();
      }
      // Files imported before go back where they went; the names of the rest are read.
      const before = remembered(doc, read.map((r) => r.path));
      const taken = new Set<string>();
      const known = before.map((p) => { if (!p || taken.has(placeKey(p))) return undefined; taken.add(placeKey(p)); return p; });
      const guesses = guessAll(doc, read.map((r) => r.path)).map((g, i) => (known[i] ? undefined : g));
      const [next, places] = settle(doc, guesses, taken);
      setDraft(next);
      setUnread(files.length - read.length);
      setItems(read.map((r, i) => {
        const place = known[i] ?? places[i];
        const saved = place && doc.levels?.[placeKey(place)];
        const level = saved ? { levelMode: "manual" as const, levels: saved } : autoLevelFor(next, place, r.greys);
        return { ...r, place, ...level };
      }));
    })();
    return () => { live = false; };
  }, [doc, files]);

  const c = draft.character;
  const rampFor = (item: Item) => {
    const layer = item.place && partOfPlace(draft, item.place)?.layers.find((l) => l.id === item.place!.layerId);
    if (layer?.keep) return undefined;
    // Not placed yet: grey.
    return levelledRamp(layer ? layerRamp(draft, c, layer) : GREY, item.levels);
  };
  const list = items ?? [];
  const item = list[picked];
  const at = item?.place, part = at && partOfPlace(draft, at), layer = part?.layers.find((l) => l.id === at?.layerId);
  const byKey = new Map(list.flatMap((x, i) => (x.place ? [[placeKey(x.place), i] as const] : [])));
  const placed = list.filter((x) => x.place);
  const isNew = (p: Part) => !doc.parts.some((x) => x.id === p.id);

  const levelFor = (d: Doc, x: Item, place: Place | undefined): Pick<Item, "levels" | "levelMode"> => {
    if (!place) return x.levelMode === "manual" ? { levels: x.levels, levelMode: "manual" } : { levels: undefined, levelMode: "raw" };
    if (x.levelMode === "manual") return { levels: x.levels, levelMode: "manual" };
    const saved = !x.place ? doc.levels?.[placeKey(place)] : undefined;
    if (saved) return { levels: saved, levelMode: "manual" };
    if (x.levelMode === "auto" || !x.place) return autoLevelFor(d, place, x.greys);
    return { levels: x.levels, levelMode: x.levelMode };
  };
  /** Puts the picked image in a place; one already there comes out. */
  const put = (place: Place | undefined, nextDraft = draft) => setItems((all) => all?.map((x, i) =>
    i === picked ? { ...x, place, ...levelFor(nextDraft, x, place) }
      : place && x.place && placeKey(x.place) === placeKey(place) ? { ...x, place: undefined, ...levelFor(nextDraft, x, undefined) } : x));
  /** Moves some images to a part, its option and layer read from their names again. */
  const moveTo = (which: number[], name: string) => {
    const others = new Set(list.flatMap((x, i) => (x.place && !which.includes(i) ? [placeKey(x.place)] : [])));
    const guesses = guessAll(doc, list.map((x) => x.path), name).filter((_, i) => which.includes(i));
    const [next, places] = settle(draft, guesses, others);
    setDraft(next);
    setItems((all) => all?.map((x, i) => {
      if (!which.includes(i)) return x;
      const place = places[which.indexOf(i)];
      return { ...x, place, ...levelFor(next, x, place) };
    }));
  };
  /** Layers made here, for pictures that differ from the rest of theirs. */
  const made = useRef(new Set<string>());
  /**
   * Some images in grey, or with their colours kept. That is a layer's: where its other drawings are the other kind,
   * the image goes to a layer of its kind in the same slot, made for it if there is none.
   */
  const keepColours = (which: number[], keep: boolean) => {
    let next = draft;
    const places = list.map((x) => x.place), mine = new Set(which.flatMap((i) => (places[i] ? [placeKey(places[i]!)] : [])));
    for (const i of which) {
      const place = places[i], p = place && partOfPlace(next, place), l = p?.layers.find((x) => x.id === place!.layerId);
      if (!place || !p || !l || l.mask || !!l.keep === keep) continue;
      const placedAt = (key: string) => places.some((x) => x && placeKey(x) === key);
      const others = p.options.some((o) => { const key = pictureKey(o, l); return !mine.has(key) && (placedAt(key) || filled(key)); });
      let to = others || made.current.has(l.id) ? p.layers.find((x) => !x.mask && !!x.keep === keep && !placedAt(placeKey({ ...place, layerId: x.id }))) : undefined;
      if (!to && !others) { next = withKeep(next, { [l.id]: keep }); continue; }
      if (!to) {
        to = { ...l, id: crypto.randomUUID(), name: keep ? COPY.keptLayer : COPY.newLayer(p.layers.length + 1), keep: keep || undefined };
        made.current.add(to.id);
        const one = to;
        // Right in front of the one it was on.
        next = { ...next, parts: next.parts.map((x) => (x.id === p.id ? { ...x, layers: [...x.layers, one] } : x)), stack: next.stack.flatMap((id) => (id === l.id ? [id, one.id] : [id])) };
      }
      places[i] = { ...place, layerId: to.id };
    }
    setDraft(next);
    setItems((all) => all?.map((x, i) => ({ ...x, place: places[i] })));
  };
  const choosePart = async (which: number[], value: string) => {
    if (!value) { put(undefined); return; }
    if (value !== "new:") { moveTo(which, value); return; }
    const name = await ask.name(COPY.nameCategory, "");
    if (!name) return;
    if (!draft.parts.some((p) => p.name.toLowerCase() === name.toLowerCase())) setDraft((d) => withPart(d, name)[0]);
    moveTo(which, name);
  };
  const chooseOption = async (value: string) => {
    if (!part || !layer) return;
    if (value) { put({ optionId: value, layerId: layer.id }); return; }
    const name = await ask.name(COPY.nameNewOption, item!.path.split("/").at(-1)!.replace(/\.[^.]+$/, ""));
    if (!name) return;
    const [next, optionId] = withOption(draft, part.id, name);
    setDraft(next);
    put({ optionId, layerId: layer.id }, next);
  };
  const editLayer = (l: Layer, change: Partial<Layer>) => {
    const next: Doc = { ...draft, parts: draft.parts.map((p) => ({ ...p, layers: p.layers.map((x) => (x.id === l.id ? { ...x, ...change } : x)) })) };
    setDraft(next);
    if (change.palette !== undefined) {
      setItems((all) => all?.map((x) => (x.place?.layerId === l.id && x.levelMode === "auto" ? { ...x, ...autoLevelFor(next, x.place, x.greys) } : x)));
    }
  };
  const renameOption = (id: string, name: string) => setDraft((d) => ({ ...d, parts: d.parts.map((p) => ({ ...p, options: p.options.map((o) => (o.id === id ? { ...o, name } : o)) })) }));
  const autoAll = () => setItems((all) => all?.map((x) => {
    const l = x.place && partOfPlace(draft, x.place)?.layers.find((y) => y.id === x.place!.layerId);
    if (!l || l.keep || l.mask) return x;
    const fitted = fitLevels(x.greys, baseAt(drawingMaterial(draft, l)));
    return fitted ? { ...x, levelMode: "auto", levels: fitted } : x;
  }));
  const rawAll = () => setItems((all) => all?.map((x) => (x.place ? { ...x, levelMode: "raw", levels: undefined } : x)));

  const finish = async () => {
    setBusy(true);
    const used = placed.map((x) => x.place!);
    const keeps = (p: Place) => !!partOfPlace(draft, p)?.layers.find((l) => l.id === p.layerId)?.keep;
    const unused = new Set([...made.current].filter((id) => !used.some((u) => u.layerId === id)));
    const kit = { ...draft, stack: draft.stack.filter((id) => !unused.has(id)), parts: draft.parts.map((p) => ({ ...p, layers: p.layers.filter((l) => !unused.has(l.id)) })) };
    const levels = { ...doc.levels }, imports = { ...doc.imports };
    for (const x of placed) {
      const key = placeKey(x.place!);
      if (x.levels && !keeps(x.place!)) levels[key] = x.levels; else delete levels[key];
      // Only the newest file for a drawing is remembered.
      for (const [path, p] of Object.entries(imports)) if (placeKey(p) === key) delete imports[path];
    }
    for (const x of placed) imports[x.path] = x.place!;
    const next = pruned(doc, { ...kit, parts: kit.parts.map((p) => ({ ...p, options: p.options.map((o) => ({ ...o, name: o.name.trim() || p.name })) })) }, used);
    const first = partOfPlace(next, used[0]!)!;
    // The character puts on the first new drawing of each category, so what came in is seen.
    let character = next.character;
    for (const p of next.parts) {
      const mine = used.find((u) => p.layers.some((l) => l.id === u.layerId));
      if (mine && !wornOf(character, p).some((o) => o.id === mine.optionId)) character = p.many ? toggled(character, p, mine.optionId) : withPick(character, p.id, mine.optionId);
    }
    await done({ doc: { ...next, character, levels, imports, partId: first.id, optionId: used[0]!.optionId, layerId: used[0]!.layerId }, files: placed.map((x) => ({ file: x.file, key: placeKey(x.place!), keep: keeps(x.place!) })) });
  };

  const partChoices = (
    <>
      <optgroup label={COPY.inKit}>{draft.parts.map((p) => <option key={p.id} value={p.name}>{p.name}</option>)}</optgroup>
      <optgroup label={COPY.addToKit}>
        {USUAL_PARTS.filter((u) => !draft.parts.some((p) => p.name === u.name)).map((u) => <option key={u.name} value={u.name}>{u.name}</option>)}
        <option value="new:">{COPY.newCategoryOpen}</option>
      </optgroup>
    </>
  );
  const moveAll = (which: number[]): ReactNode => (
    <select className="small" aria-label={COPY.moveAllTo} value="" onChange={(e) => void choosePart(which, e.target.value)}>
      <option value="" disabled>{COPY.moveAllTo}</option>
      {partChoices}
    </select>
  );
  const allColours = (which: number[]): ReactNode => (
    <select className="small" aria-label={COPY.coloursForAll} value="" onChange={(e) => keepColours(which, e.target.value === "keep")}>
      <option value="" disabled>{COPY.coloursForAll}</option>
      <option value="grey">{COPY.greyscale}</option>
      <option value="keep">{COPY.keepColours}</option>
    </select>
  );
  const chip = (i: number, replaces: boolean) => (
    <button key={i} className="filechip" aria-pressed={i === picked} title={list[i]!.path} onClick={() => setPicked(i)}>
      <Shown item={list[i]!} ramp={rampFor(list[i]!)} />
      <span>{list[i]!.path.split("/").at(-1)}</span>
      {replaces && <span className="reftag">{COPY.replaces}</span>}
    </button>
  );
  const loose = list.flatMap((x, i) => (x.place ? [] : [i]));

  return (
    <div className="veil">
      <div className="window importing" role="dialog" aria-label={COPY.importImages}>
        <div className="heading"><span>{COPY.importImages}</span><button className="small" disabled={busy} onClick={close}>{COPY.cancel}</button></div>
        {!items ? <p className="about">{COPY.opening}</p> : (
          <div className="tunebody">
            <div className="tuneside">
              {item && (
                <>
                  <Shown item={item} ramp={rampFor(item)} className="bigfile" />
                  <span className="status filename">{item.path}</span>
                  <span className="status">{item.width === doc.width && item.height === doc.height ? COPY.imageSize(item.width, item.height) : COPY.imageFitted(item.width, item.height)}</span>
                  <label className="row two">
                    <span>{COPY.category}</span>
                    <select value={part?.name ?? ""} onChange={(e) => void choosePart([picked], e.target.value)}>
                      <option value="">{COPY.leaveOut}</option>
                      {partChoices}
                    </select>
                  </label>
                  {part && layer && (
                    <>
                      <label className="row two">
                        <span>{COPY.option}</span>
                        <select value={at!.optionId} onChange={(e) => void chooseOption(e.target.value)}>
                          {part.options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                          <option value="">{COPY.newOptionOpen}</option>
                        </select>
                      </label>
                      <label className="row two">
                        <span>{COPY.layer}</span>
                        <select value={layer.id} disabled={part.layers.length < 2} onChange={(e) => put({ optionId: at!.optionId, layerId: e.target.value })}>
                          {part.layers.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                        </select>
                      </label>
                      {!layer.mask && (
                        <label className="row two">
                          <span>{COPY.colours}</span>
                          <select value={layer.keep ? "keep" : "grey"} onChange={(e) => keepColours([picked], e.target.value === "keep")}>
                            <option value="grey">{COPY.greyscale}</option>
                            <option value="keep">{COPY.keepColours}</option>
                          </select>
                        </label>
                      )}
                      {isNew(part) && !layer.keep && (
                        <label className="row two">
                          <span>{COPY.material}</span>
                          <select value={layer.palette} onChange={(e) => editLayer(layer, { palette: e.target.value })}>
                            <option value="">{COPY.featureColour}</option>
                            {draft.palettes.map((m) => <option key={m.id} value={m.id}>{materialName(m)}</option>)}
                          </select>
                        </label>
                      )}
                      {!layer.keep && <div className="heading">{COPY.levels}</div>}
                      {!layer.keep && (
                        <LevelsPanel
                          levels={item.levels}
                          greys={item.greys}
                          base={baseAt(drawingMaterial(draft, layer))}
                          mode={item.levelMode}
                          onAuto={() => setItems((all) => all?.map((x, i) => {
                            if (i !== picked) return x;
                            const fitted = fitLevels(x.greys, baseAt(drawingMaterial(draft, layer)));
                            return fitted ? { ...x, levelMode: "auto", levels: fitted } : x;
                          }))}
                          onRaw={() => setItems((all) => all?.map((x, i) => (i === picked ? { ...x, levelMode: "raw", levels: undefined } : x)))}
                          set={(levels) => setItems((all) => all?.map((x, i) => (i === picked ? { ...x, levels, levelMode: levels ? "manual" : "raw" } : x)))}
                        />
                      )}
                    </>
                  )}
                </>
              )}
            </div>

            <div className="tuneview">
              <p className="about">{[COPY.importPick, unread ? COPY.importUnread(unread) : ""].join(" ")}</p>
              {loose.length > 0 && (
                <section className="placing">
                  <div className="heading"><span>{COPY.notPlaced}</span>{moveAll(loose)}</div>
                  <div className="chips">{loose.map((i) => chip(i, false))}</div>
                </section>
              )}
              {draft.parts.map((p) => {
                const mine = list.flatMap((x, i) => (x.place && p.layers.some((l) => l.id === x.place!.layerId) ? [i] : []));
                if (!mine.length) return null;
                return (
                  <section className="placing" key={p.id}>
                    <div className="heading"><span>{p.name}{isNew(p) && <span className="count">{COPY.newInKit}</span>}</span>{allColours(mine)}{moveAll(mine)}</div>
                    <table>
                      <thead><tr><th />{p.layers.map((l) => <th key={l.id}>{l.name}</th>)}</tr></thead>
                      <tbody>
                        {p.options.map((o) => {
                          const made = !doc.parts.some((x) => x.options.some((y) => y.id === o.id));
                          if (made && !p.layers.some((l) => byKey.has(pictureKey(o, l)))) return null;
                          return (
                            <tr key={o.id}>
                              <th>{made ? <input type="text" aria-label={COPY.nameOption} value={o.name} onChange={(e) => renameOption(o.id, e.target.value)} /> : o.name}</th>
                              {p.layers.map((l) => {
                                const key = pictureKey(o, l), i = byKey.get(key);
                                return (
                                  <td key={l.id}>
                                    {i !== undefined ? chip(i, drawn(key)) : (
                                      <button className="place" disabled={!item} title={COPY.placeHere(o.name, l.name)} aria-label={COPY.placeHere(o.name, l.name)} onClick={() => put({ optionId: o.id, layerId: l.id })}>{drawn(key) ? COPY.drawn : "+"}</button>
                                    )}
                                  </td>
                                );
                              })}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </section>
                );
              })}
            </div>
          </div>
        )}
        {items && (
          <div className="comparebar">
            <button className="small" title={COPY.fitAbout} disabled={!placed.length || busy} onClick={autoAll}>{COPY.autoAll}</button>
            <button className="small" disabled={!placed.length || busy} onClick={rawAll}>{COPY.rawAll}</button>
            <span className="gap" />
            <button className="primary" disabled={!placed.length || busy} onClick={() => void finish()}>{busy ? COPY.importing : COPY.importCount(placed.length)}</button>
          </div>
        )}
      </div>
    </div>
  );
}
