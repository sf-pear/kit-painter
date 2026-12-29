import type { Layer } from "./kit";
import { BLENDS, isBlend } from "./paint/blend";
import { COPY } from "./copy";

/** How a layer that keeps its colours sits on what is under it: its blend and its opacity. */
export function LayerBlend({ layer, change }: { layer: Layer; change: (patch: Pick<Layer, "blend" | "opacity">) => void }) {
  const percent = Math.round((layer.opacity ?? 1) * 100);
  return (
    <>
      <label className="row two">
        <span>{COPY.blend}</span>
        <select value={layer.blend ?? "normal"} onChange={(e) => { const v = e.target.value; change({ blend: isBlend(v) && v !== "normal" ? v : undefined }); }}>
          {BLENDS.map((b) => <option key={b} value={b}>{COPY.blends[b]}</option>)}
        </select>
      </label>
      <label className="row">
        <span>{COPY.opacity}</span>
        <input type="range" min={0} max={100} value={percent} onChange={(e) => { const v = Number(e.target.value); change({ opacity: v < 100 ? v / 100 : undefined }); }} />
        <span className="num">{COPY.percent(percent)}</span>
      </label>
    </>
  );
}
