import { useState } from 'preact/hooks';
import { chain, go, money, useDo, useLive, yours } from '../state';
import { Back, Main, Problem } from '../ui/Bits';
import { Screen } from '../ui/Screen';
import { forget, mine } from './Home';
import { Paid } from './Paid';

/** The handover. Paying can't be undone, so this page asks once more. */
export function Pay({ me, secret }: { me: string; secret: string }) {
  const { value: tag } = useLive(() => mine(me, secret), 60000, [secret]);
  const [paid, setPaid] = useState<bigint>();
  const { busy, problem, run } = useDo();
  if (paid !== undefined) return <Paid amount={paid} words="The finder has been paid. Welcome it home." onDone={() => { forget(); go({ name: 'home' }, true); }} />;
  if (!tag) return <Screen><Back /></Screen>;
  return (
    <Screen>
      <Back />
      <h1 style={{ margin: '24px 0 20px' }}>Do you have {yours(tag.name).replace(/^Your/, 'your')} in your hands?</h1>
      <section className="glass" data-glass="0.5" style={{ padding: '24px 22px' }}>
        <p style={{ fontSize: '15px' }}>The finder gets</p>
        <p className="money" style={{ fontSize: '64px', margin: '10px 0 16px -2px' }}>{money(tag.reward)}</p>
        <p style={{ fontSize: '15px' }}>Check it's really yours and nothing is missing. You can't undo this.</p>
      </section>
      <div className="stack">
        <Problem>{problem}</Problem>
        <Main busy={busy} onClick={() => run('Paying…', async () => { await (await chain()).pay(secret, tag.finder!); setPaid(tag.reward); })}>Yes, pay {money(tag.reward)}</Main>
        <button className="button" data-glass="0.35" disabled={!!busy} onClick={() => history.back()}>Not yet</button>
      </div>
    </Screen>
  );
}
