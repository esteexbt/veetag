import { useState } from 'preact/hooks';
import type { Mine } from '../chain/index.ts';
import { behind, later } from '../live.ts';
import { goBack, goHome } from '../nav.ts';
import { useDo } from '../problems.ts';
import { chain, edit, useTag } from '../things.ts';
import { Back, Main, Problem } from '../ui/Bits.tsx';
import { Button } from '../ui/Button.tsx';
import { Screen } from '../ui/Screen.tsx';
import { money, yours } from '../words.ts';
import { Paid } from './Paid.tsx';

/** The handover. Paying can't be undone, so this page asks once more. */
export function Pay({ me, secret }: { me: string; secret: string }) {
  const tag = useTag(me, secret);
  const [paying, setPaying] = useState<{ amount: bigint; final: boolean }>();
  const { busy, problem, run } = useDo();
  // It only says Paid once Stellar says so. Until then it says Paying.
  if (paying?.final) return <Paid amount={paying.amount} words="Welcome it home." onDone={() => goHome()} />;
  if (paying) return <Paid waiting amount={paying.amount} words="Keep this open. It takes a few seconds." />;
  if (!tag)
    return (
      <Screen>
        <Back />
      </Screen>
    );

  const pay = async ({ id, reward: amount, finder, claims, returns }: Mine) => {
    const tags = await chain();
    const { done } = await tags.pay(secret, finder!);
    later(done, () => tags.ring({ id, claim: claims }, me, { kind: 'paid' }));
    setPaying({ amount, final: false });
    const putBack = edit(secret, { reward: 0n, finder: undefined, closing: false, returns: returns + 1 });
    const undo = () => {
      putBack();
      setPaying(undefined);
    };
    behind(
      done.then(() => setPaying({ amount, final: true })),
      { undo },
    );
  };
  return (
    <Screen>
      <Back />
      <h1>Do you have {yours(tag.name, 'your')} in your hands?</h1>
      <section className="glass" data-glass="0.64">
        <p className="note">The finder gets</p>
        <p className="money large">{money(tag.reward)}</p>
        <p className="note">Check it's really yours and nothing is missing. You can't undo this.</p>
      </section>
      <div className="stack">
        <Problem>{problem}</Problem>
        <Main busy={busy} onClick={() => run(() => pay(tag))}>
          Yes, pay {money(tag.reward)}
        </Main>
        <Button className="button" data-glass="0.35" disabled={!!busy} onClick={goBack}>
          Not yet
        </Button>
      </div>
    </Screen>
  );
}
