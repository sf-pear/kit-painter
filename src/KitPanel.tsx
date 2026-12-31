import { useRef, useState, type MouseEvent, type ReactNode } from "react";
import { CATEGORY, buildGroups, categoryAt, categoryEnd, featureAt, folderOf, inFolder, kitRows, oneOf, optionDrawn, withFading, wornOf, type Doc, type Layer, type Option, type Part, type Saved } from "./kit";
import type { Ask } from "./Ask";
import type { MenuOn } from "./menus";
import { Check } from "./Check";
import { COPY, materialName } from "./copy";
import { FolderPick } from "./FolderPick";
import { CloseButton } from "./CloseButton";
import { AddButton } from "./AddButton";
import { NameEdit } from "./NameEdit";
import { ChevronDownIcon, ChevronRightIcon, GripIcon, MoreIcon, PencilIcon, TrashIcon } from "./icons";
import { LayerBlend } from "./LayerBlend";
import { Masks } from "./Masks";
import { unusedPalettes } from "./lists";
import { usersOf } from "./people";
import { useReorder } from "./reorder";
import "./kit-build.css";

/** What is open in the middle: a kept character, or else the feature picked. */
export type KitOn = { saved?: string };
type Small = (key: string) => (el: HTMLCanvasElement | null) => void;
type Drawn = (key: string) => boolean;

function Dots({ doc, id }: { doc: Doc; id?: string | undefined }) {
  const m = doc.palettes.find((x) => x.id === id);
  return <span className="kitdots">{m?.colours?.slice(0, 8).map((c) => <i key={c.id} title={c.name} style={{ background: c.colour }} />)}</span>;
}
const paletteOf = (p: Part) => p.palette || p.layers.find((l) => !l.keep && !l.mask)?.palette || undefined;

/** Which palette a feature, or one of its layers, takes its colours from. */
function PalettePicker({ doc, id, none, assign }: { doc: Doc; id: string | undefined; none: string; assign: (id?: string) => void }) {
  const [query, search] = useState("");
  const m = doc.palettes.find((x) => x.id === id);
  return <details className="palettepick">
    <summary><span>{m ? materialName(m) : none}</span><Dots doc={doc} id={id} /><ChevronDownIcon /></summary>
    <input type="search" aria-label={COPY.findPalette} placeholder={COPY.findPalette} value={query} onChange={(e) => search(e.target.value)} />
    <div onClick={(e) => { if ((e.target as HTMLElement).closest("button")) { e.currentTarget.closest("details")!.open = false; search(""); } }}>
      {m && <button className="small" onClick={() => assign()}>{none}</button>}
      {doc.palettes.filter((x) => materialName(x).toLowerCase().includes(query.trim().toLowerCase())).map((x) =>
        <button key={x.id} className="small withicon" aria-pressed={x === m} onClick={() => { if (x !== m) assign(x.id); }}><span>{materialName(x)}</span><Dots doc={doc} id={x.id} /></button>)}
    </div>
  </details>;
}

/** What the character builder has: the features by category, in Build's order. */
export function KitFeatures({ doc, part, isDrawn, small, folded, fold, act }: {
  doc: Doc;
  /** The feature open in the middle, if one is. */
  part: Part | undefined;
  /** Whether a picture has anything painted on it, by its key. */
  isDrawn: Drawn;
  small: Small;
  /** The categories folded away, by name. */
  folded: ReadonlySet<string>;
  fold: (name: string) => void;
  act: {
    pick: (p: Part) => void;
    menu: (e: MouseEvent, on: MenuOn) => void;
    newFeature: (category?: string) => void;
    newCategory: () => void;
    /** A feature or category moved; `drag` is the same during one drag. */
    moved: (change: (d: Doc) => Doc, drag: string) => void;
  };
}) {
  const [only, setOnly] = useState(false);
  const groups = buildGroups(doc), named = groups.flatMap((g) => g.name ?? []);
  const list = useRef<HTMLElement>(null);
  /** A category goes past the next once there is room for all of that one above the pointer, so it never jumps back. */
  const pastCategory = (id: string, _near: number, y: number) => {
    const boxes = [...(list.current?.querySelectorAll("[data-category]") ?? [])].map((el) => el.getBoundingClientRect()), at = named.indexOf(id.slice(CATEGORY.length));
    const here = boxes[at], next = boxes[at + 1], before = boxes[at - 1];
    if (here && next && y > here.top + next.height) return at + 1;
    return before && y < before.top + before.height / 2 ? at - 1 : at;
  };
  /** Held over a folded category, a feature goes in it, last. */
  const intoFolded = (id: string, near: number) => {
    const rows = kitRows(doc), over = rows[near]?.startsWith(CATEGORY) ? rows[near]!.slice(CATEGORY.length) : undefined;
    if (!over || !folded.has(over)) return near;
    return folderOf(doc.parts.find((p) => p.id === id)!) === over ? rows.indexOf(id) : categoryEnd(doc, id, over);
  };
  const categories = useReorder(named.map((n) => CATEGORY + n), (id, to, drag) => act.moved((d) => categoryAt(d, id.slice(CATEGORY.length), to), drag), pastCategory);
  const features = useReorder(kitRows(doc), (id, to, drag) => act.moved((d) => featureAt(d, id, to), drag), intoFolded);
  const todoOf = (p: Part) => p.options.filter((o) => !optionDrawn(p, o, isDrawn)).length;
  const all = doc.parts.reduce((n, p) => n + p.options.length, 0), todo = doc.parts.reduce((n, p) => n + todoOf(p), 0);
  const left = only && todo > 0;
  const row = (p: Part) => {
    const undrawn = todoOf(p);
    return (
      <div className={`featurerow${p === part ? " on" : ""}${features.dragging === p.id ? " dragging" : ""}`} key={p.id} data-move={p.id}>
        <button className="rowface" aria-pressed={p === part} onClick={() => act.pick(p)} onContextMenu={(e) => act.menu(e, { kind: "slot", id: p.id, kit: true })}>
          {undrawn < p.options.length ? <canvas width={96} height={96} ref={small(`slot:${p.id}`)} /> : <span className="notyet" />}
          <span className="names"><b>{p.name}</b><span><small>{COPY.optionCount(p.options.length)}</small>{undrawn > 0 && <span className="todraw">{COPY.toDraw(undrawn)}</span>}</span></span>
          <Dots doc={doc} id={paletteOf(p)} />
        </button>
        <button className="grip" title={COPY.tips.move} aria-label={COPY.dragFeature(p.name)} {...features.handle(p.id)}><GripIcon /></button>
      </div>
    );
  };
  return (
    <aside className="side kitside features" aria-label={COPY.features} ref={(el) => { list.current = el; categories.box.current = el as HTMLDivElement | null; features.box.current = el as HTMLDivElement | null; }}>
      <div className="kithead"><span className="kitname">{COPY.features}</span><AddButton label={COPY.newFolder} add={act.newCategory} /></div>
      {todo > 0 && <div className="pill"><button className="small" aria-pressed={!left} onClick={() => setOnly(false)}>{COPY.all} {all}</button><button className="small" aria-pressed={left} onClick={() => setOnly(true)}>{COPY.toDrawOne} {todo}</button></div>}
      {groups.map((g) => ({ ...g, shown: g.parts.filter((p) => !left || todoOf(p)) })).filter((g) => !left || g.shown.length).map((g) => (
        <div className={`featuregroup${categories.dragging === CATEGORY + g.name ? " dragging" : ""}`} role="group" aria-label={g.name ?? COPY.noFolder} key={g.name ?? ""} {...(g.name ? { "data-category": "" } : {})}>
          {g.name && <div className="groupline" data-move={CATEGORY + g.name}>
            <button className="foldername" aria-expanded={!folded.has(g.name)} onClick={() => fold(g.name!)} onContextMenu={(e) => act.menu(e, { kind: "folder", name: g.name!, kit: true })}>{folded.has(g.name) ? <ChevronRightIcon /> : <ChevronDownIcon />}<span>{g.name}</span></button>
            <button className="bare" aria-haspopup="menu" title={COPY.tips.more} aria-label={COPY.menuFor(g.name)} onClick={(e) => act.menu(e, { kind: "folder", name: g.name!, kit: true })}><MoreIcon /></button>
            <AddButton label={COPY.addPart} add={() => act.newFeature(g.name)} />
            <button className="grip" title={COPY.tips.move} aria-label={COPY.dragCategory(g.name)} {...categories.handle(CATEGORY + g.name)}><GripIcon /></button>
          </div>}
          {!(g.name && folded.has(g.name)) && <div className={g.name ? "infolder" : undefined}>
            {g.shown.map(row)}
            {!g.shown.length && <p className="about">{COPY.empty}</p>}
          </div>}
        </div>
      ))}
    </aside>
  );
}

/** The characters kept: they are exported with the kit. */
export function KitCharacters({ doc, on, small, size, act }: {
  doc: Doc; on: KitOn; small: Small; size: { width: number; height: number };
  act: { pick: (id: string) => void; add: () => void };
}) {
  return (
    <aside className="side kitside characters" aria-label={COPY.presets}>
      <div className="kithead"><span className="kitname">{COPY.presets}</span><AddButton label={COPY.newPreset} add={act.add} /></div>
      {doc.saved.length ? <div className="faceslist">
        {doc.saved.map((s) => <button key={s.id} className="facecard" aria-pressed={on.saved === s.id} onClick={() => act.pick(s.id)}><canvas {...size} ref={small(`saved:${s.id}`)} /><span>{s.name}</span></button>)}
      </div> : <p className="about">{COPY.empty}</p>}
    </aside>
  );
}

/** The kit's palettes, and what each colours. */
export function KitPalettes({ doc, act }: {
  doc: Doc;
  act: { createPalette: () => void; /** Takes out every palette nothing is coloured by. */ removeUnused: () => void; openPalette: (id: string) => void };
}) {
  const unused = unusedPalettes(doc).map((m) => m.id);
  const row = (m: Doc["palettes"][number]) => {
    const users = usersOf(doc, m.id).map((p) => p.name).join(", ");
    return <button key={m.id} className="paletteitem" onClick={() => act.openPalette(m.id)}>
      <span className="names"><span>{materialName(m)}</span>{users && <span className="worn">{users}</span>}</span><Dots doc={doc} id={m.id} /><PencilIcon />
    </button>;
  };
  return (
    <aside className="side kitside palettes" aria-label={COPY.kitPalettes}>
      <div className="kithead"><span className="kitname">{COPY.kitPalettes}</span><AddButton label={COPY.newPalette} add={act.createPalette} /></div>
      <div className="palettelist">{doc.palettes.filter((m) => !unused.includes(m.id)).map(row)}</div>
      {unused.length > 0 && <>
        <div className="groupline"><h3>{COPY.notUsed}</h3><button className="small" onClick={act.removeUnused}>{COPY.removeUnused}</button></div>
        <div className="palettelist">{doc.palettes.filter((m) => unused.includes(m.id)).map(row)}</div>
      </>}
    </aside>
  );
}

/** What is in front of what, with someone to see it on. */
export const KitOrder = ({ children }: { children: ReactNode }) => (
  <aside className="side kitside ordering" aria-label={COPY.layerOrder}>
    <div className="kithead"><span className="kitname">{COPY.layerOrder}</span></div>
    {children}
  </aside>
);

/** A feature: what it is, the options wanted, drawn or not, and what a player may do with it. */
export function KitFeature({ doc, part, option, isDrawn, small, ask, linked, act }: {
  doc: Doc;
  part: Part;
  /** The option picked. */
  option: Option | undefined;
  isDrawn: Drawn;
  small: Small;
  ask: Ask;
  /** Which features share its colour. */
  linked: ReactNode;
  act: {
    pick: (o: Option) => void;
    draw: (o: Option) => void;
    /** Adds an option with nothing drawn; says its id. */
    plan: () => string;
    menu: (e: MouseEvent, on: MenuOn) => void;
    assign: (id?: string) => void;
    /** Which palette one layer has; none: its feature's. */
    assignLayer: (l: Layer, id?: string) => void;
    createPalette: () => void;
    openPalette: (id: string) => void;
    /** Asks, then deletes the feature. */
    remove: () => void;
    /** Goes and paints a layer. */
    drawLayer: (l: Layer) => void;
    /** Asks, then deletes a layer. */
    removeLayer: (l: Layer) => void;
    /** Makes a layer keep the colours of its pictures, or turns them grey. */
    keep: (l: Layer, keep: boolean) => void;
    change: (change: (d: Doc) => Doc) => void;
  };
}) {
  /** The option just added: its name is asked for at once. */
  const [fresh, setFresh] = useState<string>();
  const edit = (to: Partial<Part> | ((p: Part) => Partial<Part>)) => act.change((d) => ({ ...d, parts: d.parts.map((p) => (p.id === part.id ? { ...p, ...(typeof to === "function" ? to(p) : to) } : p)) }));
  const editOption = (id: string, to: Partial<Option>) => edit((p) => ({ options: p.options.map((o) => (o.id === id ? { ...o, ...to } : o)) }));
  const worn = wornOf(doc.character, part), its = paletteOf(part);
  const shown = part.layers.filter((l) => !l.mask), painted = shown.filter((l) => !l.keep);
  /** Its one layer. Where there are more, what is set for each is in the layer's own settings, in Draw. */
  const only = shown.length === 1 ? shown[0] : undefined;
  // Layers coloured alike are one row; where they aren't, each row says which layers it is for.
  const rows = [...new Set(painted.map((l) => l.palette))].map((id) => ({ id, layers: painted.filter((l) => l.palette === id) }));
  return (
    <main className="side kitside detail feature" aria-label={part.name}>
      <header className="featuretop">
        <FolderPick plain doc={doc} value={folderOf(part)} ask={ask} pick={(to) => act.change((d) => inFolder(d, part.id, to))} />
        <h2><NameEdit value={part.name} set={(name) => edit({ name })} /></h2>
        <button className="bare" disabled={doc.parts.length < 2} title={COPY.deleteThisPart(part.name)} aria-label={COPY.deleteThisPart(part.name)} onClick={act.remove}><TrashIcon /></button>
      </header>
      <div className="group">
        <div className="heading"><span>{COPY.options}</span><AddButton label={COPY.newOne(oneOf(part))} add={() => setFresh(act.plan())} /></div>
        <div className="optioncards">
          {part.options.map((o) => {
            const ready = optionDrawn(part, o, isDrawn);
            return (
              <div className={`optioncard${o === option ? " on" : ""}`} key={o.id}>
                <button className="optionface" aria-label={o.name} aria-pressed={o === option} onClick={() => act.pick(o)} onContextMenu={(e) => act.menu(e, { kind: "option", id: o.id, kit: true })}>{ready ? <canvas width={400} height={400} ref={small(`plan:${o.id}`)} /> : <span className="notyet"><span className="todraw">{COPY.toDrawOne}</span></span>}</button>
                <div className="planline">
                  <NameEdit value={o.name} set={(name) => editOption(o.id, { name })} fresh={fresh === o.id} />
                  <button className="bare" aria-haspopup="menu" title={COPY.tips.more} aria-label={COPY.menuFor(o.name)} onClick={(e) => act.menu(e, { kind: "option", id: o.id, kit: true })}><MoreIcon /></button>
                </div>
                <textarea rows={1} aria-label={COPY.about} placeholder={COPY.about} value={o.about ?? ""} onChange={(e) => editOption(o.id, { about: e.target.value || undefined })} />
                <button className="withicon" aria-label={COPY.drawOn(o.name)} onClick={() => act.draw(o)}><PencilIcon /><span>{COPY.tips.draw}</span></button>
              </div>
            );
          })}
        </div>
      </div>
      <div className="featuresets">
      <div className="group">
        <div className="heading"><span>{COPY.palette}</span>
          {rows.length === 1 && its && <button className="bare" title={COPY.tips.edit} aria-label={COPY.editPalette} onClick={() => act.openPalette(its)}><PencilIcon /></button>}
          <AddButton label={COPY.newPalette} add={act.createPalette} />
        </div>
        {!rows.length ? null : rows.length < 2 ? <><PalettePicker key={part.id} doc={doc} id={its} none={COPY.noPalette} assign={act.assign} />{linked}</> : rows.map(({ id, layers }) => {
          const uses = id || part.palette;
          return (
            <div className="layerpalette" key={id}>
              <div className="planline"><span>{layers.map((l) => l.name).join(", ")}</span>{uses && <button className="bare" title={COPY.tips.edit} aria-label={COPY.editPalette} onClick={() => act.openPalette(uses)}><PencilIcon /></button>}</div>
              <PalettePicker doc={doc} id={uses} none={id && part.palette ? COPY.featureColour : COPY.noPalette} assign={(to) => (id ? layers.forEach((l) => act.assignLayer(l, to)) : act.assign(to))} />
              {!id && linked}
            </div>
          );
        })}
        {only && <Check label={COPY.keepColours} checked={!!only.keep} set={(yes) => act.keep(only, yes)} />}
        {only?.keep && <LayerBlend doc={doc} layer={only} change={act.change} />}
      </div>
      <div className="group">
        <div className="heading"><span>{COPY.inBuild}</span></div>
        <Check label={COPY.canBeEmpty} checked={!!part.many || !!part.canBeEmpty} disabled={!!part.many} set={(yes) => edit({ canBeEmpty: yes || undefined })} />
        <Check label={COPY.many} checked={!!part.many} set={(yes) => act.change((d) => ({ ...d, parts: d.parts.map((p) => (p.id === part.id ? { ...p, many: yes || undefined } : p)), character: { ...d.character, picks: { ...d.character.picks, [part.id]: yes ? worn.map((o) => o.id) : worn.at(-1)?.id ?? null } } }))} />
        <Check label={COPY.fades} checked={!!part.fades} set={(yes) => act.change((d) => withFading(d, part.id, yes))} />
        {!only && shown.filter((l) => l.fades).map((l) => <Check key={l.id} label={`${l.name}: ${COPY.fades.toLowerCase()}`} checked={!!l.fades} set={(yes) => act.change((d) => withFading(d, l.id, yes))} />)}
        <Check label={COPY.warpsWithBuild} checked={shown.length > 0 && shown.every((l) => l.warpsWithBuild)} set={(yes) => edit((p) => ({ layers: p.layers.map((l) => (l.mask ? l : { ...l, warpsWithBuild: yes || undefined })) }))} />
      </div>
      <Masks doc={doc} part={part} change={act.change} draw={act.drawLayer} remove={act.removeLayer} />
      </div>
    </main>
  );
}

/** A character kept: it is exported with the kit. */
export function KitPerson({ saved, small, size, act }: {
  saved: Saved;
  small: Small;
  size: { width: number; height: number };
  act: { close: () => void; rename: (name: string) => void; edit: () => void; duplicate: () => void; remove: () => void };
}) {
  return (
    <main className="side kitside detail person" aria-label={saved.name}>
      <div className="featurehead"><NameEdit value={saved.name} set={act.rename} pencil /><CloseButton onClick={act.close} /></div>
      <canvas className="bigface" {...size} ref={small(`big:${saved.id}`)} />
      <button className="primary withicon" onClick={act.edit}><PencilIcon /><span>{COPY.edit}</span></button>
      <div className="pair"><button onClick={act.duplicate}>{COPY.duplicate}</button><button onClick={act.remove}>{COPY.remove}</button></div>
    </main>
  );
}
