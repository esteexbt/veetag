import { Plus } from 'lucide-preact';
import type { Mine } from '../chain/tags';
import { ago, chain, day, go, money, useLive, yours } from '../state';
import { Bar, Problem } from '../ui/Bits';
import { KindIcon } from '../ui/kinds';
import { Screen } from '../ui/Screen';

const WINDOW = 3 * 24 * 60 * 60;
const open = (tag: Mine) => tag.claimEnds > Date.now() / 1000;
const KEPT = 'veetag.tags';
type List = { me: string; tags: Mine[]; locked: number };

/** The last list, kept on this phone so the page opens full instead of empty. */
let last: List | undefined = JSON.parse(localStorage.getItem(KEPT) ?? 'null', (key, v) => (key === 'reward' ? BigInt(v) : v)) ?? undefined;
export async function load(me: string): Promise<List> {
  last = { me, ...(await (await chain()).myTags(me)) };
  localStorage.setItem(KEPT, JSON.stringify(last, (key, v) => (key === 'label' ? undefined : typeof v === 'bigint' ? `${v}` : v)));
  return last;
}
export const remembered = (me: string) => (last?.me === me ? last : undefined);

function FoundCard({ tag }: { tag: Mine }) {
  const note = useLive(async () => (await (await chain()).messages(tag.secret)).filter((n) => !n.fromOwner).at(-1)?.text ?? '', 6000, [tag.secret]);
  return (
    <section className="glass" data-glass="0.64">
      <div className="row" style={{ padding: '0 0 12px' }}>
        <span className="round"><KindIcon kind={tag.kind} /></span>
        <span><b>{tag.name}</b><small>Found {ago(tag.claimEnds - WINDOW)}</small></span>
        <span className="chip good">Found</span>
      </div>
      {note.value ? (
        <div className="said" style={{ margin: '0 0 18px 6px' }}><p className="bubble">{note.value}</p></div>
      ) : (
        <p style={{ margin: '0 0 16px' }}>{note.value === undefined ? 'Opening their message…' : 'They have it. Ask them where to meet.'}</p>
      )}
      {tag.reward > 0n && (
        <div style={{ display: 'flex', alignItems: 'baseline', marginBottom: '16px' }}>
          <span className="money" style={{ fontSize: '42px', flex: 1 }}>{money(tag.reward)}</span>
          <span style={{ fontSize: '14px' }}>locked for the finder</span>
        </div>
      )}
      <div className="pair">
        <button className="button" onClick={() => go({ name: 'chat', secret: tag.secret })}>Reply</button>
        {tag.reward > 0n ? (
          <button className="button main" onClick={() => go({ name: 'pay', secret: tag.secret })}>I have it, pay</button>
        ) : (
          <button className="button main" onClick={() => go({ name: 'lost', secret: tag.secret })}>Add a reward</button>
        )}
      </div>
    </section>
  );
}

export function Home({ me }: { me: string }) {
  const { value, problem } = useLive(() => load(me), 8000, [me]);
  const { tags, locked = 0 } = value ?? remembered(me) ?? {};
  const found = tags?.filter((tag) => tag.finder) ?? [];
  const lost = tags?.filter((tag) => !tag.finder && tag.reward > 0n) ?? [];
  const safe = tags?.filter((tag) => !tag.finder && tag.reward === 0n) ?? [];
  const title = !tags
    ? 'Your things'
    : found.length
      ? `${yours(found[0].name)} has been found`
      : lost.length
        ? `Waiting for someone to find ${yours(lost[0].name).replace(/^Your/, 'your')}`
        : tags.length
          ? 'Everything is with you'
          : locked
            ? 'Your things'
            : 'Tag the first thing you never want to lose';

  return (
    <Screen>
      <Bar account />
      <h1>{title}</h1>
      {!tags && !problem && <section className="glass" data-glass="0.64" style={{ height: '190px' }} aria-busy="true" />}
      {!tags && <Problem>{problem}</Problem>}

      {found.map((tag) => <FoundCard key={tag.secret} tag={tag} />)}

      {lost.map((tag) => (
        <section key={tag.secret} className="glass" data-glass="0.64">
          <div className="row" style={{ padding: '0 0 12px' }}>
            <span className="round"><KindIcon kind={tag.kind} /></span>
            <span><b>{tag.name}</b><small>{tag.closing && open(tag) ? `Your money is free on ${day(tag.claimEnds)}` : 'Nobody has said they found it yet'}</small></span>
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', margin: '8px 0 16px' }}>
            <span className="money" style={{ fontSize: '42px', flex: 1 }}>{money(tag.reward)}</span>
            <span style={{ fontSize: '14px' }}>waiting for a finder</span>
          </div>
          <div className="pair">
            <button className="button" onClick={() => go({ name: 'lost', secret: tag.secret })}>Change reward</button>
          </div>
        </section>
      ))}

      {tags?.length === 0 && !locked && (
        <section className="glass" data-glass="0.64">
          <p style={{ marginBottom: '16px' }}>Keys, a laptop, your school bag. Tags are free, and you only add a reward if something goes missing.</p>
          <div className="pair"><button className="button main" onClick={() => go({ name: 'add' })}><Plus size={19} /> Make a tag</button></div>
        </section>
      )}

      {!!tags?.length && !!(found.length || lost.length) && (
        <div style={{ display: 'flex', alignItems: 'center', margin: '6px 0 0' }}>
          <h2 style={{ flex: 1 }}>{safe.length ? 'With you' : 'Tag something else'}</h2>
          <button className="link" onClick={() => go({ name: 'add' })}><Plus size={17} /> Add a tag</button>
        </div>
      )}
      {!!safe.length && (
        <section className="glass rows" data-glass={found.length || lost.length ? '0.64' : '0.74'}>
          {safe.map((tag) => (
            <div className="row thing" key={tag.secret}>
              <button className="row" style={{ padding: 0 }} onClick={() => go({ name: 'tag', secret: tag.secret })}>
                <span className="round"><KindIcon kind={tag.kind} /></span>
                <span><b>{tag.name}</b></span>
              </button>
              <button className="link" onClick={() => go({ name: 'lost', secret: tag.secret })}>I lost it</button>
            </div>
          ))}
        </section>
      )}
      {locked > 0 && (
        <section className="glass" data-glass="0.64">
          <p>
            {locked === 1 ? "One tag was made on another device and can't be opened here. Open Veetag there to see it." : `${locked} tags were made on another device and can't be opened here. Open Veetag there to see them.`}
          </p>
        </section>
      )}
      {(!!safe.length || locked > 0) && !found.length && !lost.length && (
        <button className="button main" style={{ flex: 'none', marginTop: '12px' }} onClick={() => go({ name: 'add' })}><Plus size={19} /> Add a tag</button>
      )}
      <div className="room" />
    </Screen>
  );
}
/** A tag this person made, from the last list if it is there. */
export async function mine(me: string, secret: string): Promise<Mine> {
  const tag = remembered(me)?.tags.find((t) => t.secret === secret) ?? (await load(me)).tags.find((t) => t.secret === secret);
  if (!tag) throw new Error('Contract, #2');
  return tag;
}
export const forget = () => { last = undefined; localStorage.removeItem(KEPT); };
