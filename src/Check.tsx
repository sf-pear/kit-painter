/** A setting that is on or off: the words beside it tick it too. */
export function Check({ label, checked, disabled, set }: { label: string; checked: boolean; disabled?: boolean; set: (on: boolean) => void }) {
  return <label className="check"><input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => set(e.target.checked)} /><span>{label}</span></label>;
}
