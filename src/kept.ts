/** The kits kept in this browser, by id. */
import { pictureKeys, readDoc, type Doc } from "./kit";
import { read, remove, removeAll, write } from "./store";

const key = (id: string) => `doc:${id}`;
export async function readKept(id: string): Promise<Doc | undefined> { return readDoc(await read<unknown>(key(id))); }
export const keep = (id: string, doc: Doc) => write(key(id), doc);
const gone = (id: string) => `deleted:${id}`;
/** The drawings deleted from the open kit that are still here for undo. */
export const noteDeleted = (id: string, keys: string[]) => (keys.length ? write(gone(id), keys) : remove(gone(id)));
/** A kit opened again has no undo: what was deleted from it goes for good. */
export async function dropDeleted(id: string, doc: Doc): Promise<void> {
  const keys = await read<string[]>(gone(id)), its = new Set(pictureKeys(doc));
  if (!keys) return;
  for (const one of keys) if (!its.has(one)) await remove(`picture:${id}:${one}`);
  await remove(gone(id));
}
/** Deletes a kit and its pictures. */
export const dropKept = async (id: string) => { await remove(key(id)); await remove(gone(id)); await removeAll(`picture:${id}:`); };
