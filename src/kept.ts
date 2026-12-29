/** The kits kept in this browser, by id. One made by a newer copy of the app is neither opened nor written over here. */
import { isNewer, readDoc, type Doc } from "./kit";
import { read, remove, write } from "./store";

const key = (id: string) => `kit:${id}`;
export async function readKept(id: string): Promise<Doc | "newer" | undefined> {
  const v = await read<unknown>(key(id));
  return isNewer(v) ? "newer" : readDoc(v);
}
export const keep = (id: string, doc: Doc) => write(key(id), doc);
export const dropKept = (id: string) => remove(key(id));
