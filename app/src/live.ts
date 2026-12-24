// Keeps what is on screen true. Pages change at once when the person does something, and
// go back if Stellar says no.
import { useEffect, useRef, useState } from 'preact/hooks';
import { same } from './json.ts';
import { onKept, peek, put } from './kept.ts';
import { endNotice, notify } from './notice.ts';
import { explain } from './problems.ts';

/** Everything on screen that is being kept fresh. */
type Page = { name?: string; set: (value: unknown) => void; refresh: () => Promise<void> };
const pages = new Set<Page>();
onKept((name, value) => {
  for (const page of pages) if (page.name === name) page.set(value);
});

/** Look again now, on every open page. */
export function lookAgain() {
  for (const page of pages) void page.refresh();
}

// A phone slows down an app nobody is looking at. The moment they come back, look again.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) lookAgain();
});

let writes = 0;
let epoch = 0; // Goes up with every change, so an answer from before it is thrown away.
export const writing = () => writes > 0;

type Behind = {
  /** Puts the page back. Gives true when the page has already said what went wrong. */
  undo: (error: unknown) => unknown;
  /** What to say while it finishes, and once it has. */
  busy?: string;
  good?: string;
  /** For small free things: Stellar has taken it, and that is soon enough to say so. */
  sent?: Promise<unknown>;
};

/**
 * Stellar takes a few seconds to confirm. The person has already signed, so the page
 * moves on and this waits instead. If it fails, everything is put back as it was and
 * they are told. Anything with a reward in it waits until it is final.
 */
export async function behind(done: Promise<unknown>, { undo, busy, good, sent }: Behind) {
  writes++;
  epoch++;
  if (busy) notify(busy, 'busy');
  try {
    await (sent ?? done);
    if (good) notify(good, 'good');
    else if (busy) endNotice();
    await done;
  } catch (error) {
    if (undo(error) !== true) notify(explain(error), 'bad');
  } finally {
    writes--;
    epoch++;
    lookAgain();
  }
}

/** One more thing to do once it is final. If it never is, `behind` has already said so. */
export const later = <T>(done: Promise<T>, work: (result: T) => unknown) => void done.then(work).catch(console.error);

/** Load something, keep it fresh every few seconds, and pause while the phone is away. */
export function useLive<T>(load: () => Promise<T>, every: number, keys: unknown[], name?: string) {
  const [value, setValue] = useState<T | undefined>(() => (name ? peek<T>(name) : undefined));
  const [problem, setProblem] = useState('');
  const latest = useRef({ load, value });
  latest.current = { load, value };
  const set = (next: unknown) => setValue((old) => (same(old, next) ? old : (next as T)));
  const refresh = async () => {
    if (writes && latest.current.value !== undefined) return; // What's on screen is ahead of Stellar. Leave it.
    const began = epoch;
    try {
      const next = await latest.current.load();
      if (began !== epoch) return;
      if (name) put(name, next);
      else set(next);
      setProblem('');
    } catch (error) {
      setProblem(explain(error));
    }
  };
  useEffect(() => {
    let on = true;
    let timer = 0;
    const page: Page = { name, set, refresh };
    pages.add(page);
    const loop = async () => {
      if (!document.hidden) await refresh();
      if (on) timer = window.setTimeout(loop, every);
    };
    loop();
    return () => {
      on = false;
      clearTimeout(timer);
      pages.delete(page);
    };
  }, keys);
  return { value, problem };
}
