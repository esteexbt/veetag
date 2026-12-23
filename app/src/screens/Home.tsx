import { Plus, QrCode } from 'lucide-preact';
import type { Mine } from '../chain/tags';
import { WINDOW, ago, chain, day, go, money, now, useLive, useTags, yours } from '../state';
import { Problem } from '../ui/Bits';
import { KindIcon } from '../ui/kinds';
import { Screen } from '../ui/Screen';
import { Gap } from '../ui/Top';

const open = (tag: Mine) => tag.claimEnds > now();

function FoundCard({ tag }: { tag: Mine }) {
  const note = useLive(async () => (await (await chain()).talk(tag.id, tag.claims, tag.owner))?.notes.filter((n) => !n.fromOwner).at(-1)?.text ?? '', 6000, [tag.id, tag.claims], `note ${tag.id} ${tag.claims}`);
  return (
    <section className="glass" data-glass="0.64">
      <div className="row" style={{ padding: '0 0 12px' }}>
        <span className="round"><KindIcon kind={tag.kind} /></span>
        <span><b>{tag.name}</b><small>Found {ago(tag.claimEnds - WINDOW)}</small></span>
        <button className="round" aria-label={`See the tag for ${tag.name}`} onClick={() => go({ name: 'tag', secret: tag.secret })}><QrCode size={20} strokeWidth={1.6} /></button>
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
        <button className="button" onClick={() => go({ name: 'chat', id: tag.id, claim: tag.claims })}>Reply</button>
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
  const { value, problem } = useTags(me);
  const { tags, locked = 0 } = value ?? {};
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
      <Gap />
      <h1>{title}</h1>
      {!tags && !problem && <section className="glass" data-glass="0.64" style={{ height: '190px' }} aria-busy="true" />}
      {!tags && <Problem>{problem}</Problem>}

      {found.map((tag) => <FoundCard key={tag.secret} tag={tag} />)}

      {lost.map((tag) => (
        <section key={tag.secret} className="glass" data-glass="0.64">
          <div className="row" style={{ padding: '0 0 12px' }}>
            <span className="round"><KindIcon kind={tag.kind} /></span>
            <span><b>{tag.name}</b><small>{tag.closing && open(tag) ? `Your money is free on ${day(tag.claimEnds)}` : 'Nobody has found it yet'}</small></span>
            <button className="round" aria-label={`See the tag for ${tag.name}`} onClick={() => go({ name: 'tag', secret: tag.secret })}><QrCode size={20} strokeWidth={1.6} /></button>
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', margin: '8px 0 16px' }}>
            <span className="money" style={{ fontSize: '42px', flex: 1 }}>{money(tag.reward)}</span>
            <span style={{ fontSize: '14px' }}>for whoever finds it</span>
          </div>
          <button className="button" style={{ width: '100%' }} onClick={() => go({ name: 'lost', secret: tag.secret })}>Change the reward</button>
        </section>
      ))}

      {tags?.length === 0 && !locked && (
        <section className="glass" data-glass="0.64">
          <p style={{ marginBottom: '16px' }}>Keys, a laptop, your school bag. Tags are free, and you only add a reward if something goes missing.</p>
          <div className="pair"><button className="button main" onClick={() => go({ name: 'add' })}><Plus size={19} /> Make a tag</button></div>
        </section>
      )}

      {!!tags?.length && !!(found.length || lost.length) && (
        <div className="over">
          <h2>{safe.length ? 'With you' : 'Tag something else'}</h2>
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
              <button className="round" aria-label={`See the tag for ${tag.name}`} onClick={() => go({ name: 'tag', secret: tag.secret })}><QrCode size={20} strokeWidth={1.6} /></button>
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
