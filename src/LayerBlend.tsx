import { withNewBlend, withoutBlend, type Doc, type Layer } from "./kit";
import { BLENDS, isBlend } from "./paint/blend";
import { COPY } from "./copy";

const NEW = "new:";

/**
 * How a layer that keeps its colours sits on what is under it: one of the kit's named blends, or none.
 * The blend picked is tuned here too (its name, type and opacity), for every layer that uses it.
 */
export function LayerBlend({ doc, layer, change }: { doc: Doc; layer: Layer; change: (edit: (d: Doc) => Doc) => void }) {
  const on = doc.blends.find((b) => b.id === layer.blendId);
  const setLayer = (blendId: string | undefined) => (d: Doc): Doc => ({ ...d, parts: d.parts.map((p) => ({ ...p, layers: p.layers.map((l) => (l.id === layer.id ? { ...l, blendId } : l)) })) });
  const edit = (patch: Partial<NonNullable<typeof on>>) => on && change((d) => ({ ...d, blends: d.blends.map((b) => (b.id === on.id ? { ...b, ...patch } : b)) }));
  const pick = (value: string) => {
    if (value !== NEW) { change(setLayer(value || undefined)); return; }
    // A new one starts as a copy of the one picked, to tune from there.
    const id = crypto.randomUUID();
    change((d) => setLayer(id)(withNewBlend(d, id, on)));
  };
  const percent = Math.round((on?.opacity ?? 1) * 100);
  return (
    <>
      <label className="row two">
        <span>{COPY.blend}</span>
        <select value={on?.id ?? ""} onChange={(e) => pick(e.target.value)}>
          <option value="">{COPY.blendNone}</option>
          {doc.blends.map((b) => <option key={b.id} value={b.id}>{b.name || COPY.blend}</option>)}
          <option value={NEW}>{COPY.newBlend}</option>
        </select>
      </label>
      {on && (
        <>
          <label className="row two">
            <span>{COPY.name}</span>
            <input type="text" value={on.name} onChange={(e) => edit({ name: e.target.value })} />
          </label>
          <label className="row two">
            <span>{COPY.blendType}</span>
            <select value={on.blend} onChange={(e) => { const v = e.target.value; if (isBlend(v)) edit({ blend: v }); }}>
              {BLENDS.map((b) => <option key={b} value={b}>{COPY.blends[b]}</option>)}
            </select>
          </label>
          <label className="row">
            <span>{COPY.opacity}</span>
            <input type="range" min={0} max={100} value={percent} onChange={(e) => edit({ opacity: Number(e.target.value) / 100 })} />
            <span className="num">{COPY.percent(percent)}</span>
          </label>
          <p className="about">{COPY.blendShared}</p>
          <button className="small" onClick={() => change((d) => withoutBlend(d, on.id))}>{COPY.deleteBlend}</button>
        </>
      )}
    </>
  );
}
