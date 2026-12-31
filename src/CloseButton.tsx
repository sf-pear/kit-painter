import { COPY } from "./copy";
import { CloseIcon } from "./icons";

/** Dismiss a panel whose changes are already live. */
export function CloseButton({ onClick, label = COPY.close }: { onClick: () => void; label?: string }) {
  return (
    <button type="button" className="bare closebutton" aria-label={label} title={label} onClick={onClick}>
      <CloseIcon />
    </button>
  );
}
