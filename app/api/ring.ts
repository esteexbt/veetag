// Carries a notification from one phone to another. It arrives already locked for the
// phone it's going to, so this only signs for the postage. It keeps nothing.
import { addressOf, fromVeetag, hasSeed, limiter, NO_SEED } from './_guard.ts';
import { identity, isService, type Letter, post } from './_push.ts';

const senderIsBusy = limiter(60);
const phoneIsBusy = limiter(20);

const refuse = (status: number, error: string) => Response.json({ error }, { status });

/** The half of our key a browser needs before it will hand out an address. */
export const GET = () => (hasSeed ? Response.json({ key: identity().open }) : refuse(500, NO_SEED));

export async function POST(request: Request): Promise<Response> {
  if (!hasSeed) return refuse(500, NO_SEED);
  if (!fromVeetag(request)) return refuse(403, 'Only Veetag can use this.');
  const words = await request.text();
  if (words.length > 8_000) return refuse(413, 'That is too big.');
  const letter = readLetter(words);
  if (!letter) return refuse(400, 'That is not a notification.');
  if (senderIsBusy(addressOf(request)) || phoneIsBusy(letter.to.href)) return refuse(429, 'Too many. Wait a minute.');
  try {
    const answer = await post(letter);
    const isGone = answer.status === 404 || answer.status === 410; // They turned notifications off.
    if (!answer.ok && !isGone) console.error(letter.to.hostname, answer.status, (await answer.text()).slice(0, 300));
    return Response.json({ rang: answer.ok });
  } catch (error) {
    console.error(error);
    return refuse(503, 'That service is not answering.');
  }
}

function readLetter(words: string): Letter | undefined {
  try {
    const sent = JSON.parse(words) as { to: string; body: string };
    const to = new URL(sent.to);
    const body = Buffer.from(sent.body, 'base64url');
    return isService(to) && body.length >= 100 && body.length <= 4096 ? { to, body } : undefined;
  } catch {
    return undefined;
  }
}
