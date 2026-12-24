// An app that is opened from the Home Screen can stay in memory for days, still running the
// version it was opened with. When someone comes back to it, this moves it to the newest.
import { writing } from './live.ts';

const APP = /\/assets\/index-[\w-]+\.js/;
const OFTEN = 60_000;
const running = APP.exec(document.querySelector<HTMLScriptElement>('script[type=module]')?.src ?? '')?.[0];

/** Whether starting again now would lose something: half a message, a question, a payment. */
const isBusy = () =>
  writing() ||
  !!document.querySelector('dialog[open]') ||
  [...document.querySelectorAll<HTMLInputElement>('input, textarea')].some(({ value }) => value);

let looked = Date.now();
export function keepNewest() {
  document.addEventListener('visibilitychange', async () => {
    if (document.hidden || !running || Date.now() - looked < OFTEN) return;
    looked = Date.now();
    try {
      const page = await (await fetch('/', { cache: 'no-store' })).text();
      const newest = APP.exec(page)?.[0];
      if (newest && newest !== running && !isBusy()) location.reload();
    } catch (error) {
      console.debug(error); // No network. There is always next time.
    }
  });
}
