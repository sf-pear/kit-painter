/** What is kept in this browser (IndexedDB): the tones and choices as one record, the painting as a PNG. */
const DB = "kit-painter";
const STORE = "kv";

function open(): Promise<IDBDatabase> {
  return new Promise((done, fail) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => done(req.result);
    req.onerror = () => fail(req.error);
  });
}

export async function read<T>(key: string): Promise<T | undefined> {
  try {
    const db = await open();
    return await new Promise((done, fail) => {
      const req = db.transaction(STORE).objectStore(STORE).get(key);
      req.onsuccess = () => done(req.result as T | undefined);
      req.onerror = () => fail(req.error);
    });
  } catch {
    return undefined;
  }
}

export async function remove(key: string): Promise<void> {
  const db = await open();
  await new Promise<void>((done, fail) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).delete(key);
    tx.oncomplete = () => done();
    tx.onerror = () => fail(tx.error);
  });
}

/** Removes everything whose key starts like this. */
export async function removeAll(start: string): Promise<void> {
  const db = await open();
  await new Promise<void>((done, fail) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).delete(IDBKeyRange.bound(start, `${start}\uffff`));
    tx.oncomplete = () => done();
    tx.onerror = () => fail(tx.error);
  });
}

/** Several at once: all of them, or none when there is no room. */
export async function writeAll(all: readonly (readonly [string, unknown])[]): Promise<void> {
  const db = await open();
  await new Promise<void>((done, fail) => {
    const tx = db.transaction(STORE, "readwrite");
    for (const [key, value] of all) tx.objectStore(STORE).put(value, key);
    tx.oncomplete = () => done();
    tx.onerror = tx.onabort = () => fail(tx.error);
  });
}

export async function write(key: string, value: unknown): Promise<void> {
  const db = await open();
  await new Promise<void>((done, fail) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(value, key);
    tx.oncomplete = () => done();
    tx.onerror = () => fail(tx.error);
  });
}
