import type { ReactNode } from "react";
import { Check } from "./Check";
import { COPY } from "./copy";
import { LassoIcon, RectangleIcon, WandIcon } from "./icons";
import type { Selecting, SelectKind } from "./useSelecting";

/** The options of Select and Transform, in the Tool options panel. */
const KINDS: readonly [SelectKind, () => ReactNode][] = [["lasso", LassoIcon], ["box", RectangleIcon], ["wand", WandIcon]];

export function SelectOptions({ on, ready, elsewhere, slider }: { on: Selecting; /** There is something drawn to work on. */ ready: boolean; elsewhere: readonly { key: string; name: string }[]; slider: (label: string, value: number, min: number, max: number, set: (v: number) => void, shown: string) => ReactNode }) {
  const some = !!on.mask;
  return <div className="group tooloptions">
    <div className="pill wide" role="group" aria-label={COPY.select}>
      {KINDS.map(([k, Icon]) => <button key={k} className="square" title={COPY.selectKinds[k]} aria-label={COPY.selectKinds[k]} aria-pressed={on.kind === k} onClick={() => on.setKind(k)}><Icon /></button>)}
    </div>
    <div className="pill wide" role="group" aria-label={COPY.selectHow}>
      {(["new", "add", "remove"] as const).map((m) => <button key={m} className="small" aria-pressed={on.mode === m} onClick={() => on.setMode(m)}>{COPY.selectModes[m]}</button>)}
    </div>
    {on.kind === "wand" && slider(COPY.tolerance, on.tolerance, 0, 255, on.setTolerance, String(on.tolerance))}
    <div className="pair">
      <button className="small" onClick={on.invert}>{COPY.invert}</button>
      <button className="small" disabled={!some} onClick={on.deselect}>{COPY.deselect}</button>
      <button className="small" disabled={!ready} onClick={on.copy}>{COPY.copyIt}</button>
      <button className="small" disabled={!on.hasClip} onClick={on.paste}>{COPY.pasteIt}</button>
      <button className="small" disabled={!ready} onClick={() => on.flipPicked("across")}>{COPY.flipAcross}</button>
      <button className="small" disabled={!ready} onClick={() => on.flipPicked("down")}>{COPY.flipDown}</button>
    </div>
    <button className="small" disabled={!ready} onClick={on.otherSide}>{COPY.otherSide}</button>
    <div className="pair">
      <select className="small" aria-label={COPY.moveInto} value="" disabled={!some || !ready || !elsewhere.length} onChange={(e) => on.moveTo(e.target.value)}>
        <option value="" disabled>{COPY.moveInto}</option>
        {elsewhere.map((d) => <option key={d.key} value={d.key}>{d.name}</option>)}
      </select>
      <button className="small" disabled={!some || !ready} onClick={on.clear}>{COPY.clearShort}</button>
    </div>
  </div>;
}

export function TransformOptions({ on }: { on: Selecting }) {
  if (on.empty) return <div className="group tooloptions"><p className="about">{COPY.nothingToMove}</p>{on.hasClip && <button className="small" onClick={on.paste}>{COPY.pasteIt}</button>}</div>;
  return <div className="group tooloptions">
    <div className="pill wide" role="group" aria-label={COPY.transform}>
      {(["box", "warp"] as const).map((k) => <button key={k} className="small" aria-pressed={on.warp === (k === "warp")} onClick={() => on.setWarp(k === "warp")}>{COPY.transformBy[k]}</button>)}
    </div>
    <div className="pair">
      <button className="small" onClick={() => on.flip("across")}>{COPY.flipAcross}</button>
      <button className="small" onClick={() => on.flip("down")}>{COPY.flipDown}</button>
    </div>
    <button className="small" onClick={on.otherSide}>{COPY.otherSide}</button>
    <Check label={COPY.snapping} checked={on.snapping} set={on.setSnapping} />
    <FinishButtons on={on} />
  </div>;
}

/** Also on the canvas, for when the panel is away. */
export function FinishButtons({ on }: { on: Selecting }) {
  return <div className="pair"><button className="small" onClick={on.cancel}>{COPY.cancel}</button><button className="small primary" onClick={on.finish}>{COPY.putHere}</button></div>;
}
