import { useState } from "react";
import { COPY } from "./copy";
import { AddButton } from "./AddButton";
import { HeaderMenu } from "./HeaderMenu";
import { newOptionRows } from "./menus";
import { buildGroups, folderOf, type Doc, type Option, type Part } from "./kit";

const plain = (s: string) => s.trim().toLowerCase();

/** Where you are in the kit: the feature, then its option. Each opens a list to go somewhere else, or to make a new one. */
export function Crumbs({ doc, part, option, open, setOpen, small, go, newOption, newFeature }: {
  doc: Doc;
  part: Part;
  option: Option | undefined;
  open: "feature" | "option" | undefined;
  setOpen: (open: "feature" | "option" | undefined) => void;
  small: (key: string) => (el: HTMLCanvasElement | null) => void;
  go: (p: Part, o?: Option) => void;
  newOption: (p: Part, from?: Option) => void;
  newFeature: (category: string | undefined) => void;
}) {
  const [find, setFind] = useState(""), wanted = plain(find);
  const close = () => { setOpen(undefined); setFind(""); };
  const toggle = (which: "feature" | "option") => (on: boolean) => { setFind(""); setOpen(on ? which : undefined); };
  // A category's name finds everything in it.
  const groups = buildGroups(doc).map((g) => ({ ...g, parts: g.parts.filter((p) => !wanted || plain(`${p.name} ${g.name ?? ""}`).includes(wanted)) })).filter((g) => g.parts.length);
  const pick = (p: Part) => { close(); go(p); };
  return (
    <nav className="crumbs" aria-label={COPY.crumbs}>
      <i aria-hidden="true">/</i>
      <HeaderMenu label={part.name} title={COPY.pickFeature} open={open === "feature"} setOpen={toggle("feature")}>
        <div className="heading"><span>{COPY.features}</span><AddButton label={COPY.addPart} add={() => { close(); newFeature(folderOf(part)); }} /></div>
        {/* On a touch screen the keyboard would cover the list: there it waits for a tap. */}
        <input type="search" aria-label={COPY.findFeature} placeholder={COPY.findFeature} autoFocus={matchMedia("(pointer: fine)").matches} value={find} onChange={(e) => setFind(e.target.value)}
          onKeyDown={(e) => { const first = groups[0]?.parts[0]; if (e.key === "Enter" && wanted && first) pick(first); }} />
        <div className="crumblist">
          {groups.map((g) => (
            <div role="group" aria-label={g.name} key={g.name ?? ""}>
              {g.name && <div className="heading">{g.name}</div>}
              {g.parts.map((p) => <button key={p.id} className="menuitem" role="menuitemradio" aria-checked={p.id === part.id} onClick={() => pick(p)}><span>{p.name}</span><span className="status">{COPY.optionCount(p.options.length)}</span></button>)}
            </div>
          ))}
          {!groups.length && <p className="about">{COPY.nothingFound}</p>}
        </div>
      </HeaderMenu>
      <i aria-hidden="true">/</i>
      <HeaderMenu label={option?.name ?? COPY.none} title={COPY.options} open={open === "option"} setOpen={toggle("option")}>
        <div className="heading"><span>{COPY.options}</span><AddButton label={COPY.newOption} choices={newOptionRows(part, (p, from) => { close(); newOption(p, from); })} /></div>
        <div className="tiles crumblist">
          {part.options.map((o) => (
            <button key={o.id} className="option" aria-pressed={o.id === option?.id} onClick={() => { close(); go(part, o); }}>
              <canvas width={144} height={144} ref={small(`pick:${o.id}`)} /><span>{o.name}</span>
            </button>
          ))}
        </div>
      </HeaderMenu>
    </nav>
  );
}
