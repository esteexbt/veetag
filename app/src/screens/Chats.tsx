import { ChevronRight } from 'lucide-preact';
import { ago, chain, claims, go, loadTags, useLive, WINDOW } from '../state';
import { Problem } from '../ui/Bits';
import { KindIcon } from '../ui/kinds';
import { Screen } from '../ui/Screen';
import { Gap } from '../ui/Top';

type Talk = { secret: string; name: string; kind: string; owner: boolean; text: string; at: number };

/** Everyone you're talking to: finders of your things, and owners of things you found. */
async function talks(me: string): Promise<Talk[]> {
  const { look, messages } = await chain();
  const mine = (await loadTags(me)).tags
    .filter((tag) => tag.finder)
    .map((tag) => ({ secret: tag.secret, name: tag.name, kind: tag.kind, owner: true, at: tag.claimEnds - WINDOW }));
  const found = await Promise.all(
    claims().map(async ({ secret }) => {
      const tag = await look(secret);
      return tag?.finder === me ? { secret, name: 'Something you found', kind: 'other', owner: false, at: tag.claimEnds - WINDOW } : undefined;
    }),
  );
  const all = await Promise.all(
    [...mine, ...found.filter((talk) => talk !== undefined)].map(async (talk) => {
      const note = (await messages(talk.secret)).at(-1);
      const you = note && note.fromOwner === talk.owner ? 'You: ' : '';
      return { ...talk, text: note ? you + note.text : 'No messages yet', at: note?.at ?? talk.at };
    }),
  );
  return all.sort((a, b) => b.at - a.at);
}

export function Chats({ me }: { me: string }) {
  const { value: list, problem } = useLive(() => talks(me), 6000, [me], 'chats');
  return (
    <Screen>
      <Gap />
      <h1>Chats</h1>
      <section className="glass rows" data-glass="0.64">
        {list?.map((talk) => (
          <button className="row" key={talk.secret} onClick={() => go({ name: talk.owner ? 'chat' : 'finder', secret: talk.secret })}>
            <span className="round"><KindIcon kind={talk.kind} /></span>
            <span><b>{talk.name}</b><small className="cut">{talk.text}</small></span>
            <small>{ago(talk.at).replace(' ago', '')}</small>
            <ChevronRight size={18} strokeWidth={1.7} />
          </button>
        ))}
        {list?.length === 0 && <p style={{ padding: '12px 0' }}>No chats yet. When someone finds your things, or you find theirs, you agree where to meet here.</p>}
        {!list && !problem && <p style={{ padding: '12px 0' }}>Opening your chats…</p>}
      </section>
      <Problem>{list ? '' : problem}</Problem>
      <div className="room" />
    </Screen>
  );
}
