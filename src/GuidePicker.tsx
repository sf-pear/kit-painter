import { useState } from "react";
import { GUIDE_STYLES, type Guide, type GuidePreset, type GuideStyle } from "./guide";
import { COPY } from "./copy";
import { ChevronDownIcon, StarIcon, TrashIcon } from "./icons";

/** What the star marks: a built-in style ("style:anime") or a preset of your own (its id). */
export const styleKey = (s: GuideStyle) => `style:${s}`;

/**
 * The face guide's style, as a list that drops down: Off, the built-in styles, the presets you saved (any number),
 * and Save as preset at the bottom. A star shows on the row under the pointer: the starred one is your default,
 * what a new kit starts with.
 */
export function GuidePicker({ guide, presets, favourite, setFavourite, off, pickStyle, pickPreset, deletePreset, save }: {
  guide: Guide | undefined;
  presets: GuidePreset[];
  favourite: string;
  setFavourite: (key: string) => void;
  off: () => void;
  pickStyle: (style: GuideStyle) => void;
  pickPreset: (preset: GuidePreset) => void;
  deletePreset: (preset: GuidePreset) => void;
  save: () => void;
}) {
  const [open, setOpen] = useState(false);
  const on = !!guide?.on;
  const preset = on ? presets.find((p) => p.id === guide?.preset) : undefined;
  /** Lines moved since it was picked: no longer any of the list's, until it is saved as one. */
  const custom = on && !!guide?.changed;
  const current = !on ? COPY.guideOff : custom ? COPY.guideCustom : preset ? preset.name : COPY.guideStyles[guide!.style];
  const row = (key: string, name: string, chosen: boolean, pick: () => void, remove?: () => void) => (
    <div className="pickrow" key={key}>
      <button className="menuitem" role="option" aria-selected={chosen} onClick={() => { setOpen(false); pick(); }}>
        <span className="tick">{chosen ? "●" : ""}</span><span className="kitlabel">{name}</span>
      </button>
      <button className={`bare star${favourite === key ? " on" : ""}`} title={favourite === key ? COPY.guideIsDefault(name) : COPY.guideMakeDefault(name)} aria-label={favourite === key ? COPY.guideIsDefault(name) : COPY.guideMakeDefault(name)} aria-pressed={favourite === key} onClick={() => setFavourite(key)}><StarIcon on={favourite === key} /></button>
      {remove && <button className="bare" title={COPY.tips.remove} aria-label={COPY.deleteIt(name)} onClick={remove}><TrashIcon /></button>}
    </div>
  );
  return (
    <div className="picker">
      <div className="pickhead">
        <button className="small pickbutton" aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen(!open)}><span>{current}</span><ChevronDownIcon /></button>
        {custom && <button className="small" onClick={() => { setOpen(false); save(); }}>{COPY.guideSave}</button>}
      </div>
      {open && (
        <div className="picklist" role="listbox" aria-label={COPY.faceGuide}>
          <div className="pickrow"><button className="menuitem" role="option" aria-selected={!on} onClick={() => { setOpen(false); off(); }}><span className="tick">{on ? "" : "●"}</span><span className="kitlabel">{COPY.guideOff}</span></button></div>
          {(Object.keys(GUIDE_STYLES) as GuideStyle[]).map((s) => row(styleKey(s), COPY.guideStyles[s], on && !custom && !preset && guide!.style === s, () => pickStyle(s)))}
          {presets.length > 0 && <div className="status picksep">{COPY.guideYours}</div>}
          {presets.map((p) => row(p.id, p.name, !custom && preset?.id === p.id, () => pickPreset(p), () => deletePreset(p)))}
        </div>
      )}
    </div>
  );
}
