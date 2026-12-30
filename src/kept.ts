/** The kits kept in this browser, by id. */
import { readDoc, type Doc } from "./kit";
import { read, remove, removeAll, write } from "./store";

const key = (id: string) => `doc:${id}`;
export async function readKept(id: string): Promise<Doc | undefined> { return readDoc(await read<unknown>(key(id))); }
export const keep = (id: string, doc: Doc) => write(key(id), doc);
/** Deletes a kit and its pictures. */
export const dropKept = async (id: string) => { await remove(key(id)); await removeAll(`picture:${id}:`); };
