// Chats, kept on this phone so they open at once. They are private words, so they are
// locked with a key the browser holds and will use for us, but never hand over.

const NAME = 'veetag.safe';
const ask = <T,>(request: IDBRequest<T>) => new Promise<T>((done, fail) => { request.onsuccess = () => done(request.result); request.onerror = () => fail(request.error); });

let opened: Promise<{ box: IDBDatabase; key: CryptoKey }> | undefined;
const open = () => (opened ??= (async () => {
  const request = indexedDB.open(NAME, 1);
  request.onupgradeneeded = () => request.result.createObjectStore('kept');
  const box = await ask(request);
  const shelf = () => box.transaction('kept', 'readwrite').objectStore('kept');
  let key: CryptoKey | undefined = await ask(shelf().get('key'));
  if (!key) await ask(shelf().put((key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])), 'key'));
  return { box, key };
})());

/** Everything kept, unlocked. */
export async function unlockAll(): Promise<[name: string, value: string][]> {
  const { box, key } = await open();
  const shelf = box.transaction('kept').objectStore('kept');
  const [names, values] = await Promise.all([ask(shelf.getAllKeys()), ask(shelf.getAll())]);
  const all = await Promise.all(names.map(async (name, i): Promise<[string, string] | undefined> => {
    if (name === 'key') return undefined;
    const { iv, body } = values[i];
    return [String(name), new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, body))];
  }));
  return all.filter((one) => one !== undefined);
}

export async function lockAway(name: string, value: string): Promise<void> {
  const { box, key } = await open();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const body = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(value));
  await ask(box.transaction('kept', 'readwrite').objectStore('kept').put({ iv, body }, name));
}

/** Throw it all away, the key too. */
export async function emptySafe(): Promise<void> {
  const { box } = await open();
  await ask(box.transaction('kept', 'readwrite').objectStore('kept').clear());
  box.close();
  opened = undefined;
}
