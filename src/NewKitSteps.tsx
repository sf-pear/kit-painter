import { useState } from "react";
import { OFFERED } from "./kit";
import { newColourName, newPalette } from "./lists";
import { seedRamp, type Palette } from "./paint/ramp";
import { AddButton } from "./AddButton";
import { CloseButton } from "./CloseButton";
import { ColourPanel } from "./ColourDot";
import { COPY, materialName } from "./copy";
import { NameEdit } from "./NameEdit";
import { CheckIcon } from "./icons";

/** A category in New kit: what can be ticked in it. `own`: made here, so it stays though nothing in it is ticked. */
export type Planned = { id: string; name: string; features: string[]; own?: true };
export const offered = (): Planned[] => OFFERED.map((c) => ({ id: c.name, name: c.name, features: [...c.features] }));
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Step one: which features, in which categories. */
export function FeatureStep({ categories, setCategories, ticked, setTicked }: {
  categories: Planned[];
  setCategories: (to: Planned[]) => void;
  ticked: ReadonlySet<string>;
  setTicked: (to: ReadonlySet<string>) => void;
}) {
  /** The category a feature is being added to, and its name so far. */
  const [adding, setAdding] = useState<{ id: string; name: string }>(), [fresh, setFresh] = useState<string>();
  const flip = (name: string) => { const next = new Set(ticked); if (!next.delete(name)) next.add(name); setTicked(next); };
  const keep = () => {
    const name = adding?.name.trim();
    if (adding && name) {
      // One already there, in any category, is ticked: a name is used once.
      const there = categories.flatMap((c) => c.features).find((f) => same(f, name));
      if (!there) setCategories(categories.map((c) => (c.id === adding.id ? { ...c, features: [...c.features, name] } : c)));
      setTicked(new Set([...ticked, there ?? name]));
    }
    setAdding(undefined);
  };
  const rename = (id: string, name: string) => { if (!categories.some((c) => c.id !== id && same(c.name, name))) setCategories(categories.map((c) => (c.id === id ? { ...c, name } : c))); };
  const addCategory = () => {
    let name: string = COPY.newFolder, n = 1;
    while (categories.some((c) => same(c.name, name))) name = `${COPY.newFolder} ${++n}`;
    const id = crypto.randomUUID();
    setCategories([...categories, { id, name, features: [], own: true }]);
    setFresh(id);
  };
  const remove = (c: Planned) => { setTicked(new Set([...ticked].filter((f) => !c.features.includes(f)))); setCategories(categories.filter((x) => x !== c)); };
  return (
    <section className="planstep">
      <div className="kithead"><span className="kitname">{COPY.features}</span><AddButton label={COPY.newFolder} add={addCategory} /></div>
      <div className="plancategories">
        {categories.map((c) => (
          <div className="plancard" role="group" aria-label={c.name} key={c.id}>
            <div className="planline"><NameEdit value={c.name} set={(name) => rename(c.id, name)} fresh={fresh === c.id} />{c.own && <CloseButton onClick={() => remove(c)} />}<AddButton label={COPY.addPart} add={() => setAdding({ id: c.id, name: "" })} /></div>
            <div className="chips">
              {c.features.map((f) => <button type="button" key={f} className="chip withicon" aria-pressed={ticked.has(f)} onClick={() => flip(f)}>{ticked.has(f) && <CheckIcon />}<span>{f}</span></button>)}
              {adding?.id === c.id && <input
                type="text" autoFocus aria-label={COPY.addPart} placeholder={COPY.name} value={adding.name} onChange={(e) => setAdding({ id: c.id, name: e.target.value })} onBlur={keep}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); keep(); } if (e.key === "Escape") { e.stopPropagation(); setAdding(undefined); } }}
              />}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

/** Step two: the palettes, and which features each one colours. The palette picked is the one a feature is ticked for. */
export function PaletteStep({ groups, palettes, setPalettes, uses, setUses }: {
  groups: { name: string; features: string[] }[];
  palettes: Palette[];
  setPalettes: (to: Palette[]) => void;
  uses: Readonly<Record<string, string>>;
  setUses: (to: Record<string, string>) => void;
}) {
  const [picked, setPicked] = useState(palettes[0]?.id), [fresh, setFresh] = useState<string>();
  const [colouring, setColouring] = useState<{ palette: string; colour: string; by: DOMRect }>();
  const now = palettes.find((m) => m.id === picked), its = palettes.find((m) => m.id === colouring?.palette), colour = its?.colours?.find((c) => c.id === colouring?.colour);
  const change = (id: string, to: (m: Palette) => Palette) => setPalettes(palettes.map((m) => (m.id === id ? to(m) : m)));
  const add = () => {
    const made = newPalette(crypto.randomUUID(), COPY.newPalette, COPY.newColour(1));
    setPalettes([...palettes, made]); setPicked(made.id); setFresh(made.id);
  };
  const remove = (id: string) => {
    setPalettes(palettes.filter((m) => m.id !== id));
    setUses(Object.fromEntries(Object.entries(uses).map(([f, m]) => [f, m === id ? "" : m])));
    if (picked === id) setPicked(palettes.find((m) => m.id !== id)?.id);
  };
  const addColour = (m: Palette, by: DOMRect) => {
    const made = { id: crypto.randomUUID(), name: newColourName(m.colours ?? [], COPY.newColour), colour: m.colours?.at(-1)?.colour ?? "#808080", ramp: seedRamp(m) };
    change(m.id, (x) => ({ ...x, colours: [...(x.colours ?? []), made] }));
    setPicked(m.id); setColouring({ palette: m.id, colour: made.id, by });
  };
  const dots = (m: Palette | undefined) => <span className="kitdots">{m?.colours?.slice(0, 5).map((c) => <i key={c.id} style={{ background: c.colour }} />)}</span>;
  return <>
    <div className="planpair">
      <section className="planstep">
        <div className="kithead"><span className="kitname">{COPY.kitPalettes}</span><AddButton label={COPY.newPalette} add={add} /></div>
        <div className="planlist">
          {palettes.map((m) => (
            <div key={m.id} className={`plancard${m === now ? " on" : ""}`} onClick={() => setPicked(m.id)}>
              <div className="planline"><NameEdit value={materialName(m)} set={(name) => change(m.id, (x) => ({ ...x, name }))} fresh={fresh === m.id} /><CloseButton onClick={() => remove(m.id)} /></div>
              <div className="planswatches">
                {m.colours?.map((c) => <button type="button" key={c.id} className="swatch" style={{ background: c.colour }} title={c.name} aria-label={c.name} onClick={(e) => setColouring({ palette: m.id, colour: c.id, by: e.currentTarget.getBoundingClientRect() })} />)}
                <AddButton label={COPY.addColour} add={(by) => addColour(m, by)} />
              </div>
              <button type="button" className="planuses" aria-pressed={m === now}>{Object.keys(uses).filter((f) => uses[f] === m.id && groups.some((g) => g.features.includes(f))).join(", ") || COPY.notUsed}</button>
            </div>
          ))}
          {!palettes.length && <p className="about">{COPY.empty}</p>}
        </div>
      </section>
      <section className="planstep">
        <div className="kithead"><span className="kitname">{now ? COPY.usedBy(materialName(now)) : COPY.features}</span>{dots(now)}</div>
        <div className="planlist">
          {groups.filter((g) => g.features.length).map((g) => (
            <div role="group" aria-label={g.name} key={g.name}>
              <h3>{g.name}</h3>
              {g.features.map((f) => {
                const m = palettes.find((x) => x.id === uses[f]), on = !!now && m === now;
                return <label className="check planuse" key={f}>
                  <input type="checkbox" checked={on} disabled={!now} onChange={() => setUses({ ...uses, [f]: on ? "" : now!.id })} />
                  <span>{f}</span>{m && !on && <small>{materialName(m)}</small>}{dots(m)}
                </label>;
              })}
            </div>
          ))}
        </div>
      </section>
    </div>
    {its && colour && colouring && <ColourPanel
      key={colour.id} value={colour.colour} label={colour.name} by={colouring.by} close={() => setColouring(undefined)}
      onChange={(hex) => change(its.id, (m) => ({ ...m, colours: m.colours?.map((c) => (c.id === colour.id ? { ...c, colour: hex } : c)) }))}
      after={its.colours!.length > 1 && <button type="button" onClick={() => { change(its.id, (m) => ({ ...m, colours: m.colours?.filter((c) => c.id !== colour.id) })); setColouring(undefined); }}>{COPY.remove}</button>}
    />}
  </>;
}
