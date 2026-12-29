import { useEffect, useMemo, useState, type ReactNode } from "react";
import { COPY } from "./copy";

/** One question put to the user in the app's own window: a yes or no, a name to type, or something to be told. */
type Asking = { text: string; value?: string; yes: string; danger?: boolean; only?: boolean; done: (answer: string | boolean | undefined) => void };
export type Ask = {
  /** True when agreed to. */
  confirm: (text: string, yes: string) => Promise<boolean>;
  /** The same, for something that takes nothing away. */
  agree: (text: string, yes: string) => Promise<boolean>;
  /** The name typed, or nothing when cancelled or left empty. */
  name: (text: string, value: string) => Promise<string | undefined>;
  tell: (text: string) => Promise<void>;
};

function AskWindow({ asking }: { asking: Asking }) {
  const [value, setValue] = useState(asking.value ?? "");
  const typed = asking.value !== undefined;
  const cancel = () => asking.done(typed ? undefined : false);
  // Escape answers this window only, not the ones under it.
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); asking.done(typed ? undefined : false); } };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [asking, typed]);
  return (
    <div className="veil" onPointerDown={(e) => { if (e.target === e.currentTarget) cancel(); }}>
      <form className="window ask" role="alertdialog" aria-label={asking.text} onSubmit={(e) => { e.preventDefault(); asking.done(typed ? value.trim() || undefined : true); }}>
        <p>{asking.text}</p>
        {typed && <input type="text" autoFocus value={value} onFocus={(e) => e.target.select()} onChange={(e) => setValue(e.target.value)} />}
        <div className="pair">
          {asking.only ? <span /> : <button type="button" onClick={cancel}>{COPY.cancel}</button>}
          <button type="submit" autoFocus={!typed} className={asking.danger ? "danger" : "primary"} disabled={typed && !value.trim()}>{asking.yes}</button>
        </div>
      </form>
    </div>
  );
}

/** The window to show (put it last, over everything) and how to ask. */
export function useAsk(): [ReactNode, Ask] {
  const [asking, setAsking] = useState<Asking>();
  const ask = useMemo<Ask>(() => {
    const open = <T,>(a: Omit<Asking, "done">) => new Promise<T>((answer) => setAsking({ ...a, done: (v) => { setAsking(undefined); answer(v as T); } }));
    return {
      confirm: (text, yes) => open<boolean>({ text, yes, danger: true }),
      agree: (text, yes) => open<boolean>({ text, yes }),
      name: (text, value) => open<string | undefined>({ text, value, yes: COPY.done }),
      tell: async (text) => { await open<boolean>({ text, yes: COPY.ok, only: true }); },
    };
  }, []);
  return [asking && <AskWindow asking={asking} />, ask];
}
