import { FORMAT, readKitFile, type KitFile } from "./kit";

/** The sample kit that comes with the app (made by scripts/make-sample.mjs). Fetched only when it is asked for. */
export const readSampleKit = async (): Promise<KitFile | undefined> => {
  const file = await fetch(`./kits/sample.kit.json?v=${FORMAT}`, { cache: "no-store" }).catch(() => undefined);
  const kit = file?.ok ? readKitFile(await file.text()) : undefined;
  return kit === "other" ? undefined : kit;
};
