import type { Talk } from '../chain/index.ts';
import { useTags } from '../things.ts';
import { Back } from '../ui/Bits.tsx';
import { Chat, useTalk } from '../ui/Chat.tsx';
import { Screen } from '../ui/Screen.tsx';
import { date, money } from '../words.ts';

/** The headline, and the line under the messages. */
function wordsFor(talk: Talk | undefined, owner: boolean): [title: string, below: string] {
  if (talk?.paid) {
    const how = `${owner ? 'You paid' : 'You were paid'} ${money(talk.paid)} on ${date(talk.paidAt)}.`;
    return [owner ? 'It came back to you' : 'You returned it', how];
  }
  if (talk?.notes.some(({ isBack }) => isBack)) return [owner ? 'It came back to you' : 'You returned it', ''];
  if (talk && !talk.open) return ['This chat has ended', ''];
  if (!talk?.reward) return ['Agree where to meet', 'Meet somewhere busy.'];
  return owner
    ? ['Agree where to meet', 'Meet somewhere busy. Pay only when you have it in your hands.']
    : ["Don't hand it over until this says Paid", 'Meet somewhere busy.'];
}

/** One chat, still going or long finished. */
export function ChatPage({ me, id, claim }: { me: string; id: string; claim: number }) {
  const talk = useTalk({ me, id, claim });
  const tag = useTags(me).value?.tags.find((mine) => mine.id === id);
  const owner = talk ? talk.finder !== me : !!tag;
  const [title, below] = wordsFor(talk, owner);
  return (
    <Screen>
      <Back>
        <h2 className="light">{tag?.name ?? 'Something you found'}</h2>
      </Back>
      <h1>{title}</h1>
      <section className="glass" data-glass="0.64">
        <Chat talk={talk} me={me} id={id} claim={claim} owner={owner} />
      </section>
      <p className="soft small under">{below}</p>
    </Screen>
  );
}
