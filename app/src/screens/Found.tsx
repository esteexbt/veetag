import type { State } from '../chain/index.ts';
import { peek } from '../kept.ts';
import { go, goHome } from '../nav.ts';
import { claims, dropClaim, type List, now, useScan } from '../things.ts';
import { Bar, Main } from '../ui/Bits.tsx';
import { Button } from '../ui/Button.tsx';
import { Screen } from '../ui/Screen.tsx';
import { day } from '../words.ts';
import { Holding } from './Holding.tsx';
import { NewSticker } from './NewSticker.tsx';
import { Paid } from './Paid.tsx';
import { Tell } from './Tell.tsx';

/** What a scan opens. Who is looking, and what has happened to the tag, decide which page they get. */
export function Found({ me, secret }: { me: string | null; secret: string }) {
  const { value: scan, problem } = useScan(secret);
  if (!scan)
    return (
      <Screen>
        <Bar home={!!me} />
        <h1>{problem || 'Looking this up…'}</h1>
        <section className="glass waiting" data-glass="0.64" aria-busy="true" />
      </Screen>
    );

  const { id, tag } = scan;
  // A tag made a moment ago is on this phone before it is on Stellar.
  const isMine = me && (tag ? tag.owner === me : peek<List>('tags')?.tags.some((mine) => mine.secret === secret));
  if (isMine) return <Yours secret={secret} />;
  if (!tag) return <NewSticker me={me} secret={secret} />;

  const claim = claims().find((mine) => mine.secret === secret);
  if (claim && tag.returns > claim.returns) {
    const leave = (then: () => void) => () => {
      dropClaim(secret);
      then();
    };
    return (
      <Paid
        amount={BigInt(claim.reward)}
        words="You can hand it over now."
        onDone={leave(goHome)}
        onMoney={leave(() => go({ name: 'money' }, true))}
      />
    );
  }
  if (me && tag.finder === me) return <Holding me={me} secret={secret} id={id} tag={tag} />;
  if (tag.finder && tag.claimEnds > now()) return <Taken me={me} tag={tag} />;
  return <Tell me={me} secret={secret} id={id} tag={tag} />;
}

const Yours = ({ secret }: { secret: string }) => (
  <Screen>
    <Bar home />
    <h1>This one is yours</h1>
    <section className="glass" data-glass="0.64">
      <p>The sticker works. Anyone else who scans it can tell you they found it.</p>
    </section>
    <div className="stack">
      <Button className="button main" onClick={() => go({ name: 'tag', secret }, true)}>
        See this tag
      </Button>
      <Button className="button" data-glass="0.35" onClick={() => goHome()}>
        All my things
      </Button>
    </div>
  </Screen>
);

const Taken = ({ me, tag }: { me: string | null; tag: State }) => (
  <Screen>
    <Bar home={!!me} />
    <h1>Someone has already said they have this</h1>
    <section className="glass" data-glass="0.64">
      <p>
        {tag.practice
          ? 'This was a bag for trying Veetag, and another visitor got to it first. There are more.'
          : `If you're the one holding it, scan again after ${day(tag.claimEnds)}. That's when their claim runs out.`}
      </p>
    </section>
    {tag.practice && (
      <div className="stack">
        <Main onClick={() => go({ name: 'try' }, true)}>Find another bag</Main>
      </div>
    )}
  </Screen>
);
