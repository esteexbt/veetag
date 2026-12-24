// Which messages this phone has already shown.
import { watched } from './watched.ts';

const SEEN = 'veetag.seen';
const { changed, useChanges } = watched();
const seen = (): Record<string, number> => JSON.parse(localStorage.getItem(SEEN) ?? '{}');

/** They are looking at a chat, and its newest message is this old. */
export function saw(id: string, claim: number, at: number) {
  const all = seen();
  const key = `${id} ${claim}`;
  if ((all[key] ?? 0) >= at) return;
  localStorage.setItem(SEEN, JSON.stringify({ ...all, [key]: at }));
  changed();
  // Its notification has done its job.
  navigator.serviceWorker
    ?.getRegistration()
    .then((worker) => worker?.getNotifications({ tag: `${id}.${claim}` }))
    .then((shown) => shown?.forEach((one) => void one.close()))
    .catch(console.error);
}

/** Someone signed out, so nothing about their chats stays here. */
export function forgetSeen() {
  localStorage.removeItem(SEEN);
  changed();
}

/** `theirs` is when the other person last wrote, if theirs is the last word. */
export type Unread = { key: string; open: boolean; theirs?: number };
export const isNew = ({ key, open, theirs = 0 }: Unread) => open && theirs > (seen()[key] ?? 0);

/** How many chats have something new, on the menu and on the app's own icon. */
export function useUnread(chats: Unread[] = []): number {
  useChanges();
  const count = chats.filter(isNew).length;
  if (count) navigator.setAppBadge?.(count).catch(() => {});
  else navigator.clearAppBadge?.().catch(() => {});
  return count;
}
