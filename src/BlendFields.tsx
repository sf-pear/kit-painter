import { BLENDS, type Blend } from "./paint/blend";
import { Dropdown } from "./Dropdown";
import { COPY } from "./copy";

/** Blend mode and opacity, the same wherever something is mixed with what is under it: a palette, a layer that keeps its colours. */
export function BlendFields({ blend, opacity, set }: {
  blend: Blend;
  opacity: number;
  set: (to: { blend: Blend } | { opacity: number }) => void;
}) {
  const percent = Math.round(opacity * 100);
  return (
    <div className="blendfields">
      <div className="row two">
        <span>{COPY.blend}</span>
        <Dropdown label={COPY.blendMode} value={blend} choices={BLENDS.map((id) => ({ id, name: COPY.blends[id] }))} pick={(b) => set({ blend: b })} />
      </div>
      <label className="row">
        <span>{COPY.opacity}</span>
        <input type="range" min={0} max={100} value={percent} onChange={(e) => set({ opacity: Number(e.target.value) / 100 })} />
        <span className="num">{COPY.percent(percent)}</span>
      </label>
    </div>
  );
}
