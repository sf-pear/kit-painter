import { FORMAT, readKitFile, type KitFile } from "./kit";

/** The ready-made kit that comes with the app (made by scripts/make-starter.mjs). Fetched only when it is asked for. */
export const readStarterKit = async (): Promise<KitFile | undefined> => {
  const file = await fetch(`./kits/starter.kit.json?v=${FORMAT}`, { cache: "no-store" }).catch(() => undefined);
  const kit = file?.ok ? readKitFile(await file.text()) : undefined;
  return kit === "other" ? undefined : kit;
};
