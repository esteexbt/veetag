// What each page last showed. Pages open with it at once, then freshen up.
import { same, unwrite, write } from './json.ts';
import { emptySafe, lockAway, unlockAll } from './safe.ts';

const kept = new Map<string, unknown>();
/** Kept on the phone too, for the next visit. */
const lasting = ['tags', 'balance', 'marks'];
/** Kept on the phone, but locked, because they are private words. */
const isPrivate = (name: string) => name === 'chats' || name === 'history' || /^(chat|out) /.test(name);
const slot = (name: string) => `veetag.kept.2.${name}`;

type Hear = (name: string, value: unknown) => void;
const hearing: Hear[] = [];
/** Be told whenever something changes. */
export const onKept = (hear: Hear) => void hearing.push(hear);
const tell: Hear = (name, value) => {
  for (const hear of hearing) hear(name, value);
};

for (const name of lasting) {
  const saved = localStorage.getItem(slot(name));
  if (saved) kept.set(name, unwrite(saved));
}
/** Chats open a few thousandths of a second after the app does. */
unlockAll()
  .then((all) => {
    for (const [name, value] of all) {
      if (kept.has(name)) continue; // Something newer got here first.
      kept.set(name, unwrite(value));
      tell(name, kept.get(name));
    }
  })
  .catch(console.error);

export const peek = <T>(name: string) => kept.get(name) as T | undefined;

/** Keep something, and show it on every page that shows it. */
export function put(name: string, value: unknown) {
  const before = kept.get(name);
  kept.set(name, value);
  if (!same(before, value)) {
    if (lasting.includes(name) && value !== undefined) localStorage.setItem(slot(name), write(value));
    if (isPrivate(name) && value !== undefined) lockAway(name, write(value)).catch(console.error);
  }
  tell(name, value);
}

export function forgetAll() {
  kept.clear();
  for (const name of lasting) localStorage.removeItem(slot(name));
  emptySafe().catch(console.error);
}
