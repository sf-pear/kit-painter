import type { Doc } from "./kit";
import type { Ask } from "./Ask";
import { COPY } from "./copy";

const NONE = "none", NEW = "new", NAMED = "named:";

/** Which folder a slot is in: one of the kit's, a new one or none. */
export function FolderPick({ doc, value, ask, pick }: { doc: Doc; value: string | undefined; ask: Ask; pick: (to: string | undefined) => void }) {
  const names = [...new Set([...doc.folders.map((f) => f.name), ...(value ? [value] : [])])];
  const change = async (to: string) => {
    if (to === NEW) { const name = await ask.name(COPY.nameFolder, ""); if (name?.trim()) pick(name.trim()); return; }
    pick(to === NONE ? undefined : to.slice(NAMED.length));
  };
  return (
    <label className="row two">
      <span>{COPY.folder}</span>
      <select value={value ? NAMED + value : NONE} onChange={(e) => void change(e.target.value)}>
        <option value={NONE}>{COPY.noFolder}</option>
        {names.map((n) => <option key={n} value={NAMED + n}>{n}</option>)}
        <option value={NEW}>{COPY.newFolderOpen}</option>
      </select>
    </label>
  );
}
