// Chats, kept on this phone so they open at once. They are private words, so they are
// locked with a key the browser holds and will use for us, but never hand over.

const SHELF = 'kept';
const KEY = 'key';
type Locked = { iv: Uint8Array<ArrayBuffer>; body: ArrayBuffer };
type Safe = { box: IDBDatabase; key: CryptoKey };

const answer = <T>(request: IDBRequest<T>) =>
  new Promise<T>((done, fail) => {
    request.onsuccess = () => done(request.result);
    request.onerror = () => fail(request.error);
  });
const shelf = (box: IDBDatabase, mode: IDBTransactionMode) => box.transaction(SHELF, mode).objectStore(SHELF);

let opened: Promise<Safe> | undefined;
function open(): Promise<Safe> {
  opened ??= unlock();
  return opened;
}
async function unlock(): Promise<Safe> {
  const request = indexedDB.open('veetag.safe', 1);
  request.onupgradeneeded = () => request.result.createObjectStore(SHELF);
  const box = await answer(request);
  const kept: CryptoKey | undefined = await answer(shelf(box, 'readonly').get(KEY));
  if (kept) return { box, key: kept };
  const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  await answer(shelf(box, 'readwrite').put(key, KEY));
  return { box, key };
}

/** Everything kept, unlocked. */
export async function unlockAll(): Promise<[name: string, value: string][]> {
  const { box, key } = await open();
  const all = shelf(box, 'readonly');
  const [names, values] = await Promise.all([answer(all.getAllKeys()), answer(all.getAll())]);
  const locked = names.map((name, i) => [String(name), values[i]] as const).filter(([name]) => name !== KEY);
  return Promise.all(
    locked.map(async ([name, { iv, body }]: readonly [string, Locked]): Promise<[string, string]> => {
      const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, body);
      return [name, new TextDecoder().decode(plain)];
    }),
  );
}

export async function lockAway(name: string, value: string): Promise<void> {
  const { box, key } = await open();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const body = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(value));
  await answer(shelf(box, 'readwrite').put({ iv, body } satisfies Locked, name));
}

/** Throw it all away, the key too. */
export async function emptySafe(): Promise<void> {
  const { box } = await open();
  await answer(shelf(box, 'readwrite').clear());
  box.close();
  opened = undefined;
}
