import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { linkFor } from '../link.ts';
import { go, goHome } from '../nav.ts';
import { myBag } from '../practice.ts';
import { useDo } from '../problems.ts';
import { now, useScan } from '../things.ts';
import { Back, Main, Problem } from '../ui/Bits.tsx';
import { Screen } from '../ui/Screen.tsx';
import { Sticker } from '../ui/Tag.tsx';
import { Paid } from './Paid.tsx';

const NOT_YET = '0'.repeat(43); // Drawn faintly until the real one is here, so nothing jumps.

const onComputer = matchMedia('(pointer: fine)').matches;

/** Being the finder, without needing a second phone or a second person. */
export function Try({ me }: { me: string | null }) {
  const [secret, setSecret] = useState('');
  const { busy, problem, run } = useDo();
  const lose = () => run(async () => setSecret(await myBag(me)), 'Finding you a bag…');
  useEffect(() => void lose(), []);
  if (secret) return <Waiting me={me} secret={secret} />;
  return (
    <Bag link={linkFor(NOT_YET)} faint>
      <Problem>{problem}</Problem>
      <Main busy={busy} onClick={lose}>
        {problem ? 'Try again' : 'Scan it'}
      </Main>
    </Bag>
  );
}

/** The bag is out there. If they scan it with their phone, this screen follows along from the owner's side. */
function Waiting({ me, secret }: { me: string | null; secret: string }) {
  const tag = useScan(secret).value?.tag;
  const [before, setBefore] = useState<{ returns: number; reward: bigint }>();
  useEffect(() => {
    if (tag && !before) setBefore({ returns: tag.returns, reward: tag.reward });
  }, [tag, before]);
  if (tag && before && tag.returns > before.returns)
    return (
      <Paid
        amount={before.reward}
        words="The bag is back with its owner, and the finder has the reward."
        onDone={goHome}
      />
    );
  const isFound = !!tag?.finder && tag.finder !== me && tag.claimEnds > now();
  return (
    <Bag link={linkFor(secret)} title={isFound ? 'The owner knows it was found' : undefined}>
      <Main busy={isFound ? 'Waiting for the handover…' : ''} onClick={() => go({ name: 'finder', secret })}>
        Scan it
      </Main>
      {isFound ? (
        <p className="soft tiny">Their reward can't be taken back now. Finish it on the phone that scanned it.</p>
      ) : (
        onComputer && <p className="soft tiny">Or scan it with your phone, the way a stranger would.</p>
      )}
    </Bag>
  );
}

type BagProps = { link: string; title?: string; faint?: boolean; children: ComponentChildren };
const Bag = ({ link, title = 'Someone left their bag behind. This is on it', faint, children }: BagProps) => (
  <Screen>
    <Back />
    <h1>{title}</h1>
    <section className={`glass hug${faint ? ' faint' : ''}`} data-glass="0.64" aria-busy={faint}>
      <Sticker link={link} />
    </section>
    <p className="soft tiny under">Nobody really lost it. It's here for you to try, and the reward is test money.</p>
    <div className="stack">{children}</div>
  </Screen>
);
