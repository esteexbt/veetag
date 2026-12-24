import { useEffect, useState } from 'preact/hooks';
import type { State } from '../chain/index.ts';
import { behind, later, lookAgain, writing } from '../live.ts';
import { putHomeBehind } from '../nav.ts';
import { ownerPays } from '../practice.ts';
import { useDo } from '../problems.ts';
import { chain, claims, dropClaim, editScan, keepClaim, now } from '../things.ts';
import { Ask } from '../ui/Ask.tsx';
import { Bar, Main, Problem } from '../ui/Bits.tsx';
import { Button } from '../ui/Button.tsx';
import { LiveChat } from '../ui/Chat.tsx';
import { Screen } from '../ui/Screen.tsx';
import { day, money } from '../words.ts';

type Props = { me: string; secret: string; id: string; tag: State };

async function giveUp({ me, secret, id, tag }: Props) {
  const tags = await chain();
  const { done } = await tags.dropClaim(secret);
  later(done, () => tags.ring({ id, claim: tag.claims }, me, { kind: 'drop' }, secret));
  const undo = editScan(secret, { finder: undefined, claimEnds: 0 });
  dropClaim(secret);
  behind(done, { undo, busy: 'Telling them…' });
}

/** In practice there is nobody to meet, so a tap stands in for it. The rest is what really happens. */
async function meetOwner(secret: string) {
  await ownerPays(secret);
  lookAgain();
}

/** How safe the finder's reward is right now. */
function promise({ claimEnds }: State): string {
  if (writing()) return 'Locking it for you…';
  if (claimEnds > now()) return `Locked for you until ${day(claimEnds)}.`;
  return 'Your three days are over, so the owner can take it back now. They can still pay you.';
}

/** What the finder sees from the moment they say they have it until they are paid. */
export function Holding(props: Props) {
  const { me, secret, id, tag } = props;
  const [sure, setSure] = useState(false);
  const { busy, problem, run } = useDo();
  useEffect(putHomeBehind, []);
  useEffect(() => {
    // Remember what is owed, so this page can say Paid even after a restart.
    const reward = String(tag.reward);
    const known = claims().some(
      (claim) => claim.secret === secret && claim.returns === tag.returns && claim.reward === reward,
    );
    if (!known) keepClaim({ secret, returns: tag.returns, reward });
  }, [secret, tag.returns, tag.reward]);
  return (
    <Screen>
      <Bar home />
      <h1>{tag.reward > 0n ? "Don't hand it over until this says Paid" : 'The owner has been told'}</h1>
      <section className="glass owed" data-glass="0.64">
        {tag.reward > 0n && (
          <>
            <p className="money">{money(tag.reward)}</p>
            <p className="note">{promise(tag)}</p>
          </>
        )}
        <LiveChat me={me} id={id} claim={tag.claims} owner={false} />
      </section>
      {tag.practice ? (
        <div className="stack">
          <Problem>{problem}</Problem>
          <Main busy={busy} onClick={() => run(() => meetOwner(secret), 'They are checking it…')}>
            Meet them and show the bag
          </Main>
          <p className="soft tiny">A practice bag. Its owner is our server, and it always turns up.</p>
        </div>
      ) : (
        <div className="last">
          <Button className="link" disabled={!!busy} onClick={() => setSure(true)}>
            {busy || "I can't return it"}
          </Button>
          <Problem>{problem}</Problem>
        </div>
      )}
      {sure && (
        <Ask
          title="Can't return it?"
          yes="Tell them"
          no="I still can"
          onNo={() => setSure(false)}
          onYes={() => {
            setSure(false);
            run(() => giveUp(props));
          }}
        >
          You give up the reward, and someone else can say they found it.
        </Ask>
      )}
    </Screen>
  );
}
