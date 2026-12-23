import { ChevronRight, MessageCircle } from 'lucide-preact';
import type { Talk } from '../chain/tags';
import { ago, chain, claims, date, go, loadTags, money, put, type View, useLive, writing } from '../state';
import { Problem } from '../ui/Bits';
import { KindIcon } from '../ui/kinds';
import { Screen } from '../ui/Screen';
import { Gap } from '../ui/Top';

type Row = { key: string; name: string; kind: string; text: string; at: number; open: boolean; view: View };
const KEPT = 20; // The contract keeps this many chats for each tag.

/** Everyone you're talking to, and everyone you've talked to: finders of your things, and owners of things you found. */
async function rows(me: string): Promise<Row[]> {
  const { myFinds, nameOf, talk } = await chain();
  const [{ tags }, finds] = await Promise.all([loadTags(me), myFinds(me)]);
  const scanned = new Map(claims().map(({ secret }) => [nameOf(secret), secret]));
  const mine = tags.flatMap(({ id, name, kind, claims: last }) =>
    Array.from({ length: Math.min(last, KEPT) }, (_, i) => ({ id, claim: last - i, name, kind, owner: true })));
  const found = finds.map((find) => ({ ...find, name: 'You found this', kind: 'other', owner: false }));
  const all = await Promise.all(
    [...mine, ...found].map(async ({ id, claim, name, kind, owner }) => {
      const what: Talk | undefined = await talk(id, claim, me);
      const note = what?.notes.at(-1);
      if (!what || !(what.open || what.paid || note)) return undefined; // Nobody said anything, and nothing came of it.
      const secret = scanned.get(id);
      const text = what.paid
        ? `${owner ? 'Came back' : 'Returned'}, ${money(what.paid)}`
        : note ? (note.fromOwner === owner ? 'You: ' : '') + note.text : 'No messages yet';
      const view: View = !owner && what.open && secret ? { name: 'finder', secret } : { name: 'chat', id, claim };
      return { key: `${id} ${claim}`, name, kind, text, at: what.paidAt || note?.at || 0, open: what.open, view };
    }),
  );
  return all.filter((row) => row !== undefined).sort((a, b) => b.at - a.at);
}

/** Get them ready before anyone asks, so the page never has to wait. */
export const readyChats = (me: string) => rows(me).then((list) => { if (!writing()) put('chats', list); });

const List = ({ of }: { of: Row[] }) => (
  <section className="glass rows" data-glass="0.64">
    {of.map(({ key, name, kind, text, at, open, view }) => (
      <button className="row" key={key} onClick={() => go(view)}>
        <span className="round"><KindIcon kind={kind} /></span>
        <span><b>{name}</b><small className="cut">{text}</small></span>
        <small>{!at ? '' : open ? ago(at).replace(' ago', '') : date(at, true)}</small>
        <ChevronRight size={18} strokeWidth={1.7} />
      </button>
    ))}
  </section>
);

export function Chats({ me }: { me: string }) {
  const { value: list, problem } = useLive(() => rows(me), 6000, [me], 'chats');
  const open = list?.filter((row) => row.open) ?? [];
  const past = list?.filter((row) => !row.open) ?? [];
  return (
    <Screen>
      <Gap />
      <h1>Chats</h1>
      {!!open.length && <List of={open} />}
      {!!past.length && (
        <>
          {!!open.length && <div className="over"><h2>Past</h2></div>}
          <List of={past} />
        </>
      )}
      {list?.length === 0 && (
        <div className="none">
          <span className="round"><MessageCircle size={30} strokeWidth={1.4} /></span>
          <h2>No chats yet</h2>
          <p className="soft">When someone finds your things, or you find theirs, you agree where to meet here.</p>
        </div>
      )}
      {/* Only on a phone that has never seen these chats, and only if it takes a moment. */}
      {!list && !problem && <section className="ghost" aria-label="Opening your chats" aria-busy="true"><i /><i /></section>}
      <Problem>{list ? '' : problem}</Problem>
      <div className="room" />
    </Screen>
  );
}
