import { Plus } from 'lucide-preact';
import type { Mine } from '../chain/tags';
import { ago, chain, day, go, money, useLive, yours } from '../state';
import { Bar, Problem } from '../ui/Bits';
import { KindIcon } from '../ui/kinds';
import { Nav } from '../ui/Nav';
import { Screen } from '../ui/Screen';

const WINDOW = 3 * 24 * 60 * 60;
const open = (tag: Mine) => tag.claimEnds > Date.now() / 1000;
let last: Mine[] | undefined; // Shown at once when you come back to this page.

function FoundCard({ tag }: { tag: Mine }) {
  const note = useLive(async () => (await (await chain()).messages(tag.secret)).filter((n) => !n.fromOwner).at(-1)?.text ?? '', 6000, [tag.secret]);
  return (
    <section className="glass" data-glass="0.5" style={{ padding: '18px', marginBottom: '12px' }}>
      <div className="row" style={{ paddingTop: 0 }}>
        <span className="round"><KindIcon kind={tag.kind} /></span>
        <span><b>{tag.name}</b><small>Found {ago(tag.claimEnds - WINDOW)}</small></span>
        <span className="chip good">Found</span>
      </div>
      <p className="note">{note.value === undefined ? 'Opening their message…' : note.value || 'They have it. Ask them where to meet.'}</p>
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
  const { value, problem } = useLive(async () => (last = await (await chain()).myTags(me)), 8000, [me]);
  const tags = value ?? last;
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
          : 'Tag the first thing you never want to lose';

  return (
    <Screen>
      <Bar account />
      <h1 style={{ margin: '30px 0 18px' }}>{title}</h1>
      {!tags && !problem && <section className="glass" data-glass="0.5" style={{ height: '190px' }} aria-busy="true" />}
      {!tags && <Problem>{problem}</Problem>}

      {found.map((tag) => <FoundCard key={tag.secret} tag={tag} />)}

      {lost.map((tag) => (
        <section key={tag.secret} className="glass" data-glass="0.5" style={{ padding: '18px', marginBottom: '12px' }}>
          <div className="row" style={{ paddingTop: 0 }}>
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

      {tags?.length === 0 && (
        <section className="glass" data-glass="0.5" style={{ padding: '22px 18px 18px' }}>
          <p style={{ marginBottom: '16px' }}>Keys, a laptop, your school bag. Tags are free, and you only add a reward if something goes missing.</p>
          <div className="pair"><button className="button main" onClick={() => go({ name: 'add' })}><Plus size={19} /> Make a tag</button></div>
        </section>
      )}

      {!!tags?.length && !!(found.length || lost.length) && (
        <div style={{ display: 'flex', alignItems: 'center', margin: '4px 2px 0' }}>
          <h2 style={{ flex: 1 }}>{safe.length ? 'With you' : 'Tag something else'}</h2>
          <button className="link" onClick={() => go({ name: 'add' })}><Plus size={17} /> Add a tag</button>
        </div>
      )}
      {!!safe.length && (
        <section className="glass" data-glass={found.length || lost.length ? '0.5' : '0.74'} style={{ padding: '5px 16px' }}>
          {safe.map((tag) => (
            <div className="row" key={tag.secret}>
              <button className="row" style={{ padding: 0 }} onClick={() => go({ name: 'tag', secret: tag.secret })}>
                <span className="round"><KindIcon kind={tag.kind} /></span>
                <span><b>{tag.name}</b></span>
              </button>
              <button className="link" onClick={() => go({ name: 'lost', secret: tag.secret })}>I lost it</button>
            </div>
          ))}
        </section>
      )}
      {!!safe.length && !found.length && !lost.length && (
        <button className="button main" style={{ flex: 'none', marginTop: '14px' }} onClick={() => go({ name: 'add' })}><Plus size={19} /> Add a tag</button>
      )}
      <div style={{ height: '88px', flex: 'none' }} />
      <Nav here="home" />
    </Screen>
  );
}
/** A tag this person made, from the last list if it is there. */
export async function mine(me: string, secret: string): Promise<Mine> {
  const known = last?.find((tag) => tag.secret === secret);
  if (known) return known;
  last = await (await chain()).myTags(me);
  const tag = last.find((t) => t.secret === secret);
  if (!tag) throw new Error('Contract, #2');
  return tag;
}
export const forget = () => { last = undefined; };
