import type { Dispatch, SetStateAction } from "react";
import { MATERIALS, OWN_COLOUR, type Material } from "./paint/ramp";
import { pictureKey, type Doc, type Layer, type Part } from "./kit";
import { Fragment } from "react";
import { COPY, MATERIAL_ABOUT, MATERIAL_NAMES } from "./copy";

/**
 * What is set once per part, kept out of the way behind the part's settings button: its name, whether it can be
 * left off, the layers it is drawn on (and how each is coloured), and where those layers sit among all the others.
 */
export function PartSettings({ doc, part, setDoc, forget, close }: {
  doc: Doc;
  part: Part;
  setDoc: Dispatch<SetStateAction<Doc>>;
  /** Drops pictures that no longer belong to anything. */
  forget: (keys: string[]) => void;
  close: () => void;
}) {
  const edit = (change: (p: Part) => Part) => setDoc((d) => ({ ...d, parts: d.parts.map((p) => (p.id === part.id ? change(p) : p)) }));
  const editLayer = (id: string, change: Partial<Layer>) => edit((p) => ({ ...p, layers: p.layers.map((l) => (l.id === id ? { ...l, ...change } : l)) }));
  const addLayer = () => {
    const id = crypto.randomUUID();
    setDoc((d) => ({
      ...d,
      parts: d.parts.map((p) => (p.id === part.id ? { ...p, layers: [...p.layers, { id, name: COPY.newLayer(p.layers.length + 1), material: "plain" }] } : p)),
      // In front of the part's front-most layer.
      stack: (() => {
        const at = Math.max(...part.layers.map((l) => d.stack.indexOf(l.id)));
        return [...d.stack.slice(0, at + 1), id, ...d.stack.slice(at + 1)];
      })(),
    }));
  };
  const deleteLayer = (l: Layer) => {
    if (part.layers.length < 2 || !window.confirm(COPY.deleteLayer(l.name))) return;
    forget(part.options.map((o) => pictureKey(o, l)));
    setDoc((d) => ({
      ...d,
      parts: d.parts.map((p) => (p.id === part.id ? { ...p, layers: p.layers.filter((x) => x.id !== l.id) } : p)),
      stack: d.stack.filter((id) => id !== l.id),
      layerId: d.layerId === l.id ? part.layers.find((x) => x.id !== l.id)!.id : d.layerId,
    }));
  };
  const deletePart = () => {
    if (doc.parts.length < 2 || !window.confirm(COPY.deletePart(part.name))) return;
    forget(part.options.flatMap((o) => part.layers.map((l) => pictureKey(o, l))));
    close();
    setDoc((d) => {
      const parts = d.parts.filter((p) => p.id !== part.id);
      const next = parts[0]!;
      return { ...d, parts, stack: d.stack.filter((id) => !part.layers.some((l) => l.id === id)), partId: next.id, layerId: next.layers[next.layers.length - 1]!.id, compare: d.compare === part.id ? next.id : d.compare };
    });
  };
  const move = (id: string, by: 1 | -1) =>
    setDoc((d) => {
      const i = d.stack.indexOf(id), j = i + by;
      if (i < 0 || j < 0 || j >= d.stack.length) return d;
      const stack = [...d.stack];
      [stack[i], stack[j]] = [stack[j]!, stack[i]!];
      return { ...d, stack };
    });
  const named = (id: string) => {
    const p = doc.parts.find((x) => x.layers.some((l) => l.id === id))!;
    return { part: p, layer: p.layers.find((l) => l.id === id)! };
  };

  return (
    <div className="veil" onPointerDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="window" role="dialog" aria-label={COPY.partSettings(part.name)}>
        <div className="heading"><span>{COPY.partSettings(part.name)}</span><button className="small" onClick={close}>{COPY.done}</button></div>

        <label className="row two">
          <span>{COPY.name}</span>
          <input type="text" value={part.name} onChange={(e) => edit((p) => ({ ...p, name: e.target.value }))} />
        </label>
        <label className="check">
          <input type="checkbox" checked={!!part.many || !!part.canBeEmpty} disabled={!!part.many} onChange={(e) => edit((p) => ({ ...p, canBeEmpty: e.target.checked || undefined }))} />
          {COPY.canBeEmpty}
        </label>
        <label className="check">
          <input type="checkbox" checked={!!part.many} onChange={(e) => edit((p) => ({ ...p, many: e.target.checked || undefined }))} />
          {COPY.many}
        </label>

        <div className="heading"><span>{COPY.layers}</span><button className="small" onClick={addLayer}>{COPY.addLayer}</button></div>
        {part.layers.map((l) => (
          <Fragment key={l.id}>
          <div className={`layerrow${l.material === "own" ? " coloured" : ""}`}>
            <input type="text" aria-label={COPY.name} value={l.name} onChange={(e) => editLayer(l.id, { name: e.target.value })} />
            <select aria-label={COPY.material} value={l.material} onChange={(e) => editLayer(l.id, { material: e.target.value as Material })}>
              {(Object.keys(MATERIALS) as Material[]).map((m) => <option key={m} value={m}>{MATERIAL_NAMES[m]}</option>)}
            </select>
            {l.material === "own" && <input type="color" aria-label={COPY.layerColour} title={COPY.layerColour} value={l.colour ?? OWN_COLOUR} onChange={(e) => editLayer(l.id, { colour: e.target.value })} />}
            <button className="small" disabled={part.layers.length < 2} onClick={() => deleteLayer(l)}>{COPY.remove}</button>
          </div>
          <p className="about">{MATERIAL_ABOUT[l.material]}</p>
          </Fragment>
        ))}

        <div className="heading">{COPY.order}</div>
        <div className="order">
          {/* Front on top, like a layer list. */}
          {[...doc.stack].reverse().map((id) => {
            const n = named(id), i = doc.stack.indexOf(id);
            return (
              <div className={`orderrow${n.part.id === part.id ? " mine" : ""}`} key={id}>
                <span>{n.part.name}{n.part.layers.length > 1 ? ` · ${n.layer.name}` : ""}</span>
                <button className="small" aria-label={COPY.forward} title={COPY.forward} disabled={i >= doc.stack.length - 1} onClick={() => move(id, 1)}>↑</button>
                <button className="small" aria-label={COPY.back} title={COPY.back} disabled={i <= 0} onClick={() => move(id, -1)}>↓</button>
              </div>
            );
          })}
        </div>

        <button className="small danger" disabled={doc.parts.length < 2} onClick={deletePart}>{COPY.deleteThisPart(part.name)}</button>
      </div>
    </div>
  );
}
