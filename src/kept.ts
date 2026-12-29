/**
 * The kits kept in this browser, by id. One made by a newer copy of the app is neither opened nor written over here.
 * Copies from before kits had a format number can't know that, so kits are kept where those don't look; what they
 * kept is read once, and left as it was.
 */
import { isNewer, readDoc, type Doc } from "./kit";
import { read, remove, write } from "./store";

const key = (id: string) => `doc:${id}`, before = (id: string) => `kit:${id}`;
export async function readKept(id: string): Promise<Doc | "newer" | undefined> {
  const v = (await read<unknown>(key(id))) ?? (await read<unknown>(before(id)));
  return isNewer(v) ? "newer" : readDoc(v);
}
export const keep = (id: string, doc: Doc) => write(key(id), doc);
export const dropKept = async (id: string) => { await remove(key(id)); await remove(before(id)); };
