import { COPY } from "./copy";

/** Dismiss a panel whose changes are already live. */
export function CloseButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className="bare closebutton" aria-label={COPY.close} title={COPY.close} onClick={onClick}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
        <path d="M5 5l14 14M19 5 5 19" />
      </svg>
    </button>
  );
}
