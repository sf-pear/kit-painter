import { useCallback, useState } from "react";
import { createPortal } from "react-dom";
import { ContextMenu } from "./ContextMenu";
import { ChevronDownIcon } from "./icons";

/** A button with what is picked on it, which opens the list to pick from. */
export function Dropdown<T extends string>({ label, value, choices, pick }: {
  label: string;
  value: T;
  choices: readonly { id: T; name: string }[];
  pick: (id: T) => void;
}) {
  const [at, setAt] = useState<DOMRect>(), close = useCallback(() => setAt(undefined), []);
  const name = choices.find((c) => c.id === value)?.name ?? "";
  return <>
    <button type="button" className="dropdown" aria-haspopup="menu" aria-label={`${label}: ${name}`} onClick={(e) => setAt(e.currentTarget.getBoundingClientRect())}><span>{name}</span><ChevronDownIcon /></button>
    {at && createPortal(<ContextMenu x={at.left} y={at.bottom + 2} close={close} rows={choices.map((c) => ({ name: c.name, on: c.id === value, pick: () => { if (c.id !== value) pick(c.id); } }))} />, document.body)}
  </>;
}
