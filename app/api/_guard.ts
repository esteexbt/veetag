// What both services check before they do anything.

/** The one secret this app has. Everything the services sign with follows from it. */
export const seed = process.env.SPONSOR_SEED ?? '';
export const hasSeed = seed.length >= 32;
export const NO_SEED = 'SPONSOR_SEED is not set.';

/** Whether a page of ours sent this. Another site can't use a visitor's browser to call us. */
export function fromVeetag(request: Request): boolean {
  const from = request.headers.get('origin');
  return !from || new URL(from).host === request.headers.get('host');
}

const MINUTE = 60_000;
const ROOM = 5000; // People remembered at once.

/** Slows down anyone hammering a service. Each server keeps its own count, in memory only. */
export function limiter(most: number) {
  const recent = new Map<string, number[]>();
  return (who: string): boolean => {
    const now = Date.now();
    const times = (recent.get(who) ?? []).filter((at) => now - at < MINUTE);
    recent.set(who, [...times, now]);
    if (recent.size > ROOM) recent.clear();
    return times.length >= most;
  };
}
export const addressOf = (request: Request) => request.headers.get('x-forwarded-for')?.split(',')[0] ?? 'local';
