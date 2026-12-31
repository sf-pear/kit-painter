import { useEffect, useRef } from "react";
import type { MenuOn } from "./menus";
import { COPY } from "./copy";
import { MoreIcon } from "./icons";

/** Opens the menu of a thing at a place on the screen. `by`: what was pressed. */
export type OpenMenu = (at: { x: number; y: number; by: DOMRect }, on: MenuOn) => void;

/**
 * The "…" of a thing: a tap opens its menu, and so does a right-click anywhere on the thing, the nearest element around
 * the button with `data-thing`. The right-click is heard here and nowhere else, so no menu is out of a finger's reach.
 * `each`: the thing is a list where one is picked. The button is for that one, a right-click for the one under it, by
 * its `data-each`. With none picked (`on`) the button waits.
 */
export function MoreButton({ name, on, each, open }: { name: string; on: MenuOn | undefined; each?: ((id: string) => MenuOn) | undefined; open: OpenMenu }) {
  const button = useRef<HTMLButtonElement>(null), now = useRef({ on, each, open });
  now.current = { on, each, open };
  useEffect(() => {
    const thing = button.current?.closest<HTMLElement>("[data-thing]");
    if (!thing) return;
    const rightClick = (e: MouseEvent) => {
      const { on, each, open } = now.current, under = e.target as Element;
      // In a text box it is the browser's own: Paste.
      if (under.closest("input[type=text], textarea")) return;
      const one = each ? under.closest<HTMLElement>("[data-each]") : thing, its = each ? one && each(one.dataset.each!) : on;
      if (!one || !its) return;
      e.preventDefault();
      // From the keyboard there is no pointer.
      const by = one.getBoundingClientRect(), pointed = e.clientX || e.clientY;
      open({ x: pointed ? e.clientX : by.left, y: pointed ? e.clientY : by.bottom + 4, by }, its);
    };
    thing.addEventListener("contextmenu", rightClick);
    return () => thing.removeEventListener("contextmenu", rightClick);
  }, []);
  return (
    <button ref={button} className="bare more" aria-haspopup="menu" title={COPY.tips.more} aria-label={COPY.menuFor(name)} disabled={!on}
      onClick={(e) => { const by = e.currentTarget.getBoundingClientRect(); if (on) open({ x: by.left, y: by.bottom + 4, by }, on); }}><MoreIcon /></button>
  );
}
