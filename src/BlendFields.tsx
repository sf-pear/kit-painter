import { BLENDS, isBlend, type Blend } from "./paint/blend";
import { COPY } from "./copy";

/** Blend mode and opacity, the same wherever something is mixed with what is under it: a palette, a layer's named blend. */
export function BlendFields({ blend, opacity, set, hold }: {
  blend: Blend;
  opacity: number;
  set: (to: { blend: Blend } | { opacity: number }) => void;
  /** For the slider: told when it is taken hold of. */
  hold?: { onPointerDown: () => void; onFocus: () => void };
}) {
  const percent = Math.round(opacity * 100);
  return (
    <>
      <label className="row two">
        <span>{COPY.blendMode}</span>
        <select value={blend} onChange={(e) => { const v = e.target.value; if (isBlend(v)) set({ blend: v }); }}>
          {BLENDS.map((b) => <option key={b} value={b}>{COPY.blends[b]}</option>)}
        </select>
      </label>
      <label className="row">
        <span>{COPY.opacity}</span>
        <input type="range" min={0} max={100} value={percent} {...hold} onChange={(e) => set({ opacity: Number(e.target.value) / 100 })} />
        <span className="num">{COPY.percent(percent)}</span>
      </label>
    </>
  );
}
