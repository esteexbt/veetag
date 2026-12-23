import { date, money, useTags } from '../state';
import { Back } from '../ui/Bits';
import { Chat, useTalk } from '../ui/Chat';
import { Screen } from '../ui/Screen';

/** One chat, still going or long finished. */
export function ChatPage({ me, id, claim }: { me: string; id: string; claim: number }) {
  const talk = useTalk({ me, id, claim });
  const tag = useTags(me).value?.tags.find((t) => t.id === id);
  const owner = talk ? talk.finder !== me : !!tag;
  const paid = talk && talk.paid > 0n;
  const title = paid
    ? owner ? 'It came back to you' : 'You returned it'
    : talk && !talk.open ? 'This chat has ended' : owner ? 'Agree where to meet' : "Don't hand it over until this says Paid";
  return (
    <Screen>
      <Back><h2 className="light">{tag?.name ?? 'Something you found'}</h2></Back>
      <h1>{title}</h1>
      <section className="glass" data-glass="0.64">
        <Chat talk={talk} me={me} id={id} claim={claim} owner={owner} />
      </section>
      <p className="soft small" style={{ margin: '16px 0' }}>
        {paid
          ? `${owner ? 'You paid' : 'You were paid'} ${money(talk.paid)} on ${date(talk.paidAt)}.`
          : talk && !talk.open ? '' : owner ? 'Meet somewhere busy. Pay only when you have it in your hands.' : 'Meet somewhere busy.'}
      </p>
    </Screen>
  );
}
