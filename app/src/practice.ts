// Trying Veetag from the finder's side, with a bag our own server has "lost". Everything
// that happens to it is real, on the test network. Only the bag isn't.
import { Told } from './errors.ts';
import { chain, now } from './things.ts';

const KEPT = 'veetag.practice';

async function askOwner(step: 'lose' | 'stock' | 'answer' | 'pay', secret?: string): Promise<{ secret?: string }> {
  const answer = await fetch('/api/try', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ step, secret }),
  });
  const said = await answer.json();
  if (!answer.ok) throw new Told(said.error);
  return said;
}

/** The secret of a bag lost for this person alone. The same one until they have returned it. */
export async function myBag(me: string | null): Promise<string> {
  const before = localStorage.getItem(KEPT);
  const { look } = await chain();
  const tag = before ? await look(before) : undefined;
  const isFree = !tag?.finder || tag.finder === me || tag.claimEnds < now();
  if (before && tag && tag.reward > 0n && isFree) return before;
  const { secret } = await askOwner('lose');
  localStorage.setItem(KEPT, secret!);
  askOwner('stock').catch(console.error); // For whoever comes next.
  return secret!;
}

/** The owner writes back. */
export const ownerAnswers = (secret: string) => askOwner('answer', secret);
/** The owner has seen the bag, and pays. */
export const ownerPays = (secret: string) => askOwner('pay', secret);
