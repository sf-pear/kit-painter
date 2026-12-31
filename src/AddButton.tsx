import { useCallback, useState } from "react";
import { createPortal } from "react-dom";
import { ContextMenu } from "./ContextMenu";
import { PlusIcon } from "./icons";

/** The one way to add: a plus at the end of the heading of the list it adds to. With `choices` it asks which kind first. */
export function AddButton({ label, add, choices, disabled }: {
  /** What is added: "New palette". */
  label: string;
  add?: (by: DOMRect) => void;
  choices?: { name: string; pick: () => void }[];
  disabled?: boolean;
}) {
  const [at, setAt] = useState<DOMRect>(), close = useCallback(() => setAt(undefined), []);
  return <>
    <button type="button" className="bare add" title={label} aria-label={label} aria-haspopup={choices ? "menu" : undefined} disabled={disabled} onClick={(e) => { const by = e.currentTarget.getBoundingClientRect(); if (choices) setAt(by); else add?.(by); }}><PlusIcon /></button>
    {at && choices && createPortal(<ContextMenu x={at.left} y={at.bottom + 2} close={close} rows={choices} />, document.body)}
  </>;
}
