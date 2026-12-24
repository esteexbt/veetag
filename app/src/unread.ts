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

/** `theirs` is when the other person wrote each thing they said since this side last did. */
export type Unread = { key: string; open: boolean; theirs: number[] };
/** How many messages in a chat this phone hasn't shown yet. */
export function newIn({ key, open, theirs }: Unread): number {
  const last = seen()[key] ?? 0;
  return open ? theirs.filter((at) => at > last).length : 0;
}

/** How many new messages there are in all, for the menu and the app's own icon. */
export function useUnread(chats: Unread[] = []): number {
  useChanges();
  const count = chats.reduce((sum, chat) => sum + newIn(chat), 0);
  if (count) navigator.setAppBadge?.(count).catch(() => {});
  else navigator.clearAppBadge?.().catch(() => {});
  return count;
}
