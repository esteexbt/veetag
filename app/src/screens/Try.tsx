import { useEffect, useState } from 'preact/hooks';
import { linkFor } from '../link.ts';
import { go } from '../nav.ts';
import { myBag } from '../practice.ts';
import { useDo } from '../problems.ts';
import { Back, Main, Problem } from '../ui/Bits.tsx';
import { Screen } from '../ui/Screen.tsx';
import { Sticker } from '../ui/Tag.tsx';

const NOT_YET = '0'.repeat(43); // Drawn faintly until the real one is here, so nothing jumps.

const onComputer = matchMedia('(pointer: fine)').matches;

/** Being the finder, without needing a second phone or a second person. */
export function Try({ me }: { me: string | null }) {
  const [secret, setSecret] = useState('');
  const { busy, problem, run } = useDo();
  const lose = () => run(async () => setSecret(await myBag(me)), 'Losing a bag for you…');
  useEffect(() => void lose(), []);
  return (
    <Screen>
      <Back />
      <h1>You spot a bag on the bus. This is on it</h1>
      <section className={`glass hug${secret ? '' : ' faint'}`} data-glass="0.64" aria-busy={!secret}>
        <Sticker link={linkFor(secret || NOT_YET)} />
      </section>
      <p className="soft tiny under">Nobody really lost it. It's here for you to try, and the reward is test money.</p>
      <div className="stack">
        <Problem>{problem}</Problem>
        <Main busy={busy} onClick={secret ? () => go({ name: 'finder', secret }) : lose}>
          {secret || !problem ? 'Scan it' : 'Try again'}
        </Main>
        {onComputer && <p className="soft tiny">Or scan it with your phone, the way a stranger would.</p>}
      </div>
    </Screen>
  );
}
