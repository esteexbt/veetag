import { Plus, QrCode } from 'lucide-preact';
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import type { Mine } from '../chain/index.ts';
import { useLive } from '../live.ts';
import { go } from '../nav.ts';
import { notify } from '../notice.ts';
import { sayItsHome, withPost } from '../post.ts';
import { chain, isFound, type List, markHome, now, type Thing, useTags, WINDOW } from '../things.ts';
import { Ask } from '../ui/Ask.tsx';
import { Problem } from '../ui/Bits.tsx';
import { Button } from '../ui/Button.tsx';
import { thin } from '../ui/icons.ts';
import { KindIcon } from '../ui/kinds.tsx';
import { Rolling } from '../ui/Rolling.tsx';
import { Screen } from '../ui/Screen.tsx';
import { Gap } from '../ui/Top.tsx';
import { ago, day, hasOrHave, yours } from '../words.ts';

type Of = { tag: Thing };

const SeeTag = ({ tag }: Of) => (
  <Button
    className="round"
    aria-label={`See the tag for ${tag.name}`}
    onClick={() => go({ name: 'tag', secret: tag.secret })}
  >
    <QrCode {...thin} />
  </Button>
);

/** The top of a card: what it is, what's happening to it, and the way to its tag. */
const Head = ({ tag, children }: Of & { children: ComponentChildren }) => (
  <div className="row head">
    <span className="round">
      <KindIcon kind={tag.kind} />
    </span>
    <span>
      <b>{tag.name}</b>
      <small>{children}</small>
    </span>
    <SeeTag tag={tag} />
  </div>
);

const Reward = ({ tag, children }: Of & { children: string }) => (
  <p className="reward">
    <span className="money">
      <Rolling units={tag.reward} />
    </span>{' '}
    <small>{children}</small>
  </p>
);

const AddTag = ({ className }: { className: string }) => (
  <Button className={className} onClick={() => go({ name: 'add' })}>
    <Plus size={className === 'link' ? 17 : 19} /> Add a tag
  </Button>
);

/** Someone has it. The one card that needs an answer now. */
function FoundCard({ tag }: Of) {
  const { id, claims, owner } = tag;
  const { value: note } = useLive(
    async () => {
      const talk = withPost({ id, claim: claims }, await (await chain()).talk(id, claims, owner), true);
      return talk?.notes.findLast(({ fromOwner }) => !fromOwner)?.text ?? '';
    },
    6000,
    [id, claims],
    `note ${id} ${claims}`,
  );
  const [sure, setSure] = useState(false);
  const isRewarded = tag.reward > 0n;
  return (
    <section className="glass" data-glass="0.64">
      <Head tag={tag}>Found {ago(tag.claimEnds - WINDOW)}</Head>
      {note ? (
        <div className="said first">
          <p className="bubble">{note}</p>
        </div>
      ) : (
        <p className="gap">{note === undefined ? 'Opening their message…' : 'They have it. Ask them where to meet.'}</p>
      )}
      {isRewarded && <Reward tag={tag}>locked for the finder</Reward>}
      <div className="pair">
        <Button className="button" onClick={() => go({ name: 'chat', id, claim: claims })}>
          Reply
        </Button>
        {isRewarded ? (
          <Button className="button main" onClick={() => go({ name: 'pay', secret: tag.secret })}>
            I have it, pay
          </Button>
        ) : (
          <Button className="button main" onClick={() => setSure(true)}>
            I have it back
          </Button>
        )}
      </div>
      {!isRewarded && (
        <div className="links">
          <AddReward tag={tag} />
        </div>
      )}
      {sure && (
        <Ask
          title="Is it back with you?"
          yes="Yes, I have it"
          no="Not yet"
          onNo={() => setSure(false)}
          onYes={() => {
            sayItsHome({ id, claim: claims }, owner);
            markHome(tag);
            notify('Welcome it home', 'good');
          }}
        >
          This thanks them for you and closes the chat.
        </Ask>
      )}
    </section>
  );
}

const AddReward = ({ tag }: Of) => (
  <Button className="link" onClick={() => go({ name: 'lost', secret: tag.secret })}>
    Add a reward
  </Button>
);

/** Lost, and its owner didn't put a reward on it. The tag still works. */
const MissingCard = ({ tag }: Of) => (
  <section className="glass" data-glass="0.64">
    <Head tag={tag}>Nobody has found it yet</Head>
    <p className="gap">Whoever scans the tag can message you here.</p>
    <div className="pair">
      <Button className="button" onClick={() => markHome(tag)}>
        I found it
      </Button>
      <Button className="button main" onClick={() => go({ name: 'lost', secret: tag.secret })}>
        Add a reward
      </Button>
    </div>
  </section>
);

const LostCard = ({ tag }: Of) => (
  <section className="glass" data-glass="0.64">
    <Head tag={tag}>
      {tag.closing && tag.claimEnds > now() ? `Your money is free on ${day(tag.claimEnds)}` : 'Nobody has found it yet'}
    </Head>
    <Reward tag={tag}>for whoever finds it</Reward>
    <Button className="button full" onClick={() => go({ name: 'lost', secret: tag.secret })}>
      Change the reward
    </Button>
  </section>
);

const SafeRow = ({ tag }: Of) => (
  <div className="row thing">
    <Button className="row" onClick={() => go({ name: 'tag', secret: tag.secret })}>
      <span className="round">
        <KindIcon kind={tag.kind} />
      </span>
      <span>
        <b>{tag.name}</b>
      </span>
    </Button>
    <SeeTag tag={tag} />
    <Button className="link" onClick={() => go({ name: 'lost', secret: tag.secret })}>
      I lost it
    </Button>
  </div>
);

const FirstTag = () => (
  <section className="glass" data-glass="0.64">
    <p className="gap">
      Your keys, your laptop, your school bag. It's free, and whoever finds it can scan the tag and message you.
    </p>
    <div className="pair">
      <Button className="button main" onClick={() => go({ name: 'add' })}>
        <Plus size={19} /> Make a tag
      </Button>
    </div>
    <div className="links">
      <Button className="link" onClick={() => go({ name: 'try' })}>
        See what a finder sees
      </Button>
    </div>
  </section>
);

/** Tags whose names only another device can open. */
const LockedCard = ({ count }: { count: number }) => (
  <section className="glass" data-glass="0.64">
    <p>
      {count === 1
        ? "One tag was made on another device and can't be opened here. Open Veetag there to see it."
        : `${count} tags were made on another device and can't be opened here. Open Veetag there to see them.`}
    </p>
  </section>
);

/** The news in one line. What was found matters more than what is lost, and both more than what is safe. */
function headline({ tags, locked }: List, found?: Mine, lost?: Mine): string {
  if (found) return `${yours(found.name)} ${hasOrHave(found.name)} been found`;
  if (lost) return `Waiting for someone to find ${yours(lost.name, 'your')}`;
  if (tags.length) return 'Everything is with you';
  return locked ? 'Your things' : 'Tag the first thing you never want to lose';
}

export function Home({ me }: { me: string }) {
  const { value: list, problem } = useTags(me);
  if (!list)
    return (
      <Screen>
        <Gap />
        <h1>Your things</h1>
        {!problem && <section className="glass waiting" data-glass="0.64" aria-busy="true" />}
        <Problem>{problem}</Problem>
      </Screen>
    );

  const { tags, locked } = list;
  const found = tags.filter(isFound);
  const others = tags.filter((tag) => !isFound(tag));
  const lost = others.filter((tag) => tag.reward > 0n);
  const missing = others.filter((tag) => !tag.reward && tag.missing);
  const safe = others.filter((tag) => !tag.reward && !tag.missing);
  const away = found.length + lost.length + missing.length > 0;
  return (
    <Screen>
      <Gap />
      <h1>{headline(list, found[0], lost[0] ?? missing[0])}</h1>
      {found.map((tag) => (
        <FoundCard key={tag.secret} tag={tag} />
      ))}
      {lost.map((tag) => (
        <LostCard key={tag.secret} tag={tag} />
      ))}
      {missing.map((tag) => (
        <MissingCard key={tag.secret} tag={tag} />
      ))}
      {!tags.length && !locked && <FirstTag />}
      {away && (
        <div className="over">
          <h2>{safe.length ? 'With you' : 'Tag something else'}</h2>
          <AddTag className="link" />
        </div>
      )}
      {safe.length > 0 && (
        <section className="glass rows" data-glass={away ? '0.64' : '0.74'}>
          {safe.map((tag) => (
            <SafeRow key={tag.secret} tag={tag} />
          ))}
        </section>
      )}
      {locked > 0 && <LockedCard count={locked} />}
      {!away && (safe.length > 0 || locked > 0) && <AddTag className="button main after" />}
      <div className="room" />
    </Screen>
  );
}
