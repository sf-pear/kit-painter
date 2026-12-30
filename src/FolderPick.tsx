import { foldersOf, type Doc } from "./kit";
import type { Ask } from "./Ask";
import { COPY } from "./copy";

const NONE = "none", BASE = "base", NEW = "new", NAMED = "named:";
/** The folder a typed name is for: "Base" is the base, whoever writes it. */
export const folderNamed = (name: string): string | true => (name.trim().toLowerCase() === COPY.baseFolder.toLowerCase() ? true : name.trim());

/** Which folder a slot is in: one of the kit's, the base, a new one or none. */
export function FolderPick({ doc, value, ask, pick }: { doc: Doc; /** `true`: the base. */ value: string | true | undefined; ask: Ask; pick: (to: string | true | undefined) => void }) {
  const names = [...new Set([...foldersOf(doc), ...(typeof value === "string" ? [value] : [])])];
  const change = async (to: string) => {
    if (to === NEW) { const name = await ask.name(COPY.nameFolder, ""); if (name?.trim()) pick(folderNamed(name)); return; }
    pick(to === BASE ? true : to === NONE ? undefined : to.slice(NAMED.length));
  };
  return (
    <label className="row two">
      <span>{COPY.folder}</span>
      <select value={value === true ? BASE : value ? NAMED + value : NONE} onChange={(e) => void change(e.target.value)}>
        <option value={NONE}>{COPY.noFolder}</option>
        <option value={BASE}>{COPY.baseFolder}</option>
        {names.map((n) => <option key={n} value={NAMED + n}>{n}</option>)}
        <option value={NEW}>{COPY.newFolderOpen}</option>
      </select>
    </label>
  );
}
