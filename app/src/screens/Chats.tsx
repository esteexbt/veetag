import { ChevronRight, MessageCircle } from 'lucide-preact';
import type { Find, Talk } from '../chain/index.ts';
import { useLive } from '../live.ts';
import { go, type View } from '../nav.ts';
import { withPost } from '../post.ts';
import { chain, claims, loadTags } from '../things.ts';
import { Problem } from '../ui/Bits.tsx';
import { Button } from '../ui/Button.tsx';
import { Counted } from '../ui/Count.tsx';
import { beside } from '../ui/icons.ts';
import { KindIcon } from '../ui/kinds.tsx';
import { Screen } from '../ui/Screen.tsx';
import { Gap } from '../ui/Top.tsx';
import { newIn, type Unread, useUnread } from '../unread.ts';
import { ago, money, shortDate } from '../words.ts';

type Row = { key: string; name: string; kind: string; text: string; at: number; view: View } & Unread;
type Known = Find & { name: string; kind: string; owner: boolean };
const KEPT = 20; // The contract keeps this many chats for each tag.

/** The last thing that happened in a chat, in one line. */
function lastWords({ paid, notes }: Talk, owner: boolean): string {
  if (paid) return `${owner ? 'Came back' : 'Returned'}, ${money(paid)}`;
  const note = notes.at(-1);
  if (!note) return 'No messages yet';
  return note.fromOwner === owner ? `You: ${note.text}` : note.text;
}

/** Everyone you're talking to, and everyone you've talked to: finders of your things, and owners of things you found. */
async function load(me: string): Promise<Row[]> {
  const { myFinds, nameOf, talk } = await chain();
  const [{ tags }, finds] = await Promise.all([loadTags(me), myFinds(me)]);
  const scanned = new Map(claims().map(({ secret }) => [nameOf(secret), secret]));
  const mine = tags.flatMap(({ id, name, kind, claims: last }) =>
    Array.from({ length: Math.min(last, KEPT) }, (_, i): Known => ({ id, claim: last - i, name, kind, owner: true })),
  );
  const found = finds.map((find): Known => ({ ...find, name: 'You found this', kind: 'other', owner: false }));
  const rows = await Promise.all(
    [...mine, ...found].map(async ({ id, claim, name, kind, owner }): Promise<Row | undefined> => {
      const chat = withPost({ id, claim }, await talk(id, claim, me), owner);
      const last = chat?.notes.at(-1);
      if (!chat || !(chat.open || chat.paid || last)) return undefined; // Nobody said anything, and nothing came of it.
      const secret = scanned.get(id);
      const view: View = !owner && chat.open && secret ? { name: 'finder', secret } : { name: 'chat', id, claim };
      const at = chat.paidAt || last?.at || 0;
      const mine = chat.notes.findLastIndex(({ fromOwner }) => fromOwner === owner);
      const theirs = chat.notes.slice(mine + 1).map(({ at }) => at);
      return { theirs, key: `${id} ${claim}`, name, kind, text: lastWords(chat, owner), at, open: chat.open, view };
    }),
  );
  return rows.filter((row) => row !== undefined).sort((a, b) => b.at - a.at);
}

const whenOf = ({ at, open }: Row) => (!at ? '' : open ? ago(at).replace(' ago', '') : shortDate(at));

const Rows = ({ rows }: { rows: Row[] }) => (
  <section className="glass rows" data-glass="0.64">
    {rows.map((row) => (
      <Button className="row" key={row.key} onClick={() => go(row.view)}>
        <Counted count={newIn(row)}>
          <span className="round">
            <KindIcon kind={row.kind} />
          </span>
        </Counted>
        <span>
          <b>{row.name}</b>
          <small className="cut">{row.text}</small>
        </span>
        <small>{whenOf(row)}</small>
        <ChevronRight {...beside} />
      </Button>
    ))}
  </section>
);

const None = () => (
  <div className="none">
    <span className="round">
      <MessageCircle size={30} strokeWidth={1.4} />
    </span>
    <h2>No chats yet</h2>
    <p className="soft">When someone finds your things, or you find theirs, you agree where to meet here.</p>
  </div>
);

/** Only on a phone that has never seen these chats, and only if it takes a moment. */
const Opening = () => (
  <section className="ghost" aria-label="Opening your chats" aria-busy="true">
    <i />
    <i />
  </section>
);

/** How many new messages there are. Kept fresh on every page, so the menu can say so. */
export function useNewMessages(me: string | null): number {
  const { value } = useLive(async () => (me ? load(me) : []), 12000, [me], me ? 'chats' : undefined);
  return useUnread(me ? value : []);
}

export function Chats({ me }: { me: string }) {
  const { value: rows, problem } = useLive(() => load(me), 6000, [me], 'chats');
  const open = rows?.filter((row) => row.open) ?? [];
  const past = rows?.filter((row) => !row.open) ?? [];
  return (
    <Screen>
      <Gap />
      <h1>Chats</h1>
      {open.length > 0 && <Rows rows={open} />}
      {open.length > 0 && past.length > 0 && (
        <div className="over">
          <h2>Past</h2>
        </div>
      )}
      {past.length > 0 && <Rows rows={past} />}
      {rows?.length === 0 && <None />}
      {!rows && !problem && <Opening />}
      <Problem>{rows ? '' : problem}</Problem>
      <div className="room" />
    </Screen>
  );
}
