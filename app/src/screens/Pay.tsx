import { useState } from 'preact/hooks';
import { behind, chain, edit, goBack, goHome, money, useDo, useTags, yours } from '../state';
import { Back, Main, Problem } from '../ui/Bits';
import { Screen } from '../ui/Screen';
import { Paid } from './Paid';

/** The handover. Paying can't be undone, so this page asks once more. */
export function Pay({ me, secret }: { me: string; secret: string }) {
  const tag = useTags(me).value?.tags.find((t) => t.secret === secret);
  const [paying, setPaying] = useState<{ amount: bigint; sent: boolean }>();
  const { busy, problem, run } = useDo();
  // It only says Paid once Stellar says so. Until then it says Paying.
  if (paying) return <Paid amount={paying.amount} waiting={!paying.sent} words={paying.sent ? 'Welcome it home.' : 'Keep this open. It takes a few seconds.'} onDone={paying.sent ? () => goHome() : undefined} />;
  if (!tag) return <Screen><Back /></Screen>;
  const pay = async () => {
    const { reward: amount, finder } = tag;
    const tags = await chain();
    const { done } = await tags.pay(secret, finder!);
    done.then(() => tags.ring(tag.id, tag.claims, me, { kind: 'paid' })).catch(console.error);
    setPaying({ amount, sent: false });
    const undo = edit(secret, { reward: 0n, finder: undefined, closing: false, returns: tag.returns + 1 });
    behind(done.then(() => setPaying({ amount, sent: true })), () => { undo(); setPaying(undefined); });
  };
  return (
    <Screen>
      <Back />
      <h1>Do you have {yours(tag.name).replace(/^Your/, 'your')} in your hands?</h1>
      <section className="glass" data-glass="0.64">
        <p style={{ fontSize: '15px' }}>The finder gets</p>
        <p className="money" style={{ fontSize: '64px', margin: '10px 0 16px -2px' }}>{money(tag.reward)}</p>
        <p style={{ fontSize: '15px' }}>Check it's really yours and nothing is missing. You can't undo this.</p>
      </section>
      <div className="stack">
        <Problem>{problem}</Problem>
        <Main busy={busy} onClick={() => run('Waiting for you…', pay)}>Yes, pay {money(tag.reward)}</Main>
        <button className="button" data-glass="0.35" disabled={!!busy} onClick={goBack}>Not yet</button>
      </div>
    </Screen>
  );
}
