import { Lock } from 'lucide-preact';
import { useState } from 'preact/hooks';
import { chain, day, go, money, useDo, useLive, yours } from '../state';
import { Back, Main, Problem } from '../ui/Bits';
import { Screen } from '../ui/Screen';
import { forget, mine } from './Home';

export function Lost({ me, secret }: { me: string; secret: string }) {
  const { value: tag } = useLive(() => mine(me, secret), 60000, [secret]);
  const { value: balance, refresh } = useLive(async () => (await chain()).balance(me), 15000, [me]);
  const [amount, setAmount] = useState('10');
  const [answer, setAnswer] = useState('');
  const { busy, problem, run } = useDo();
  const units = BigInt(Math.round((Number(amount) || 0) * 100)) * 100_000n;
  const short = balance !== undefined && units > balance;
  const has = (tag?.reward ?? 0n) > 0n;
  const finish = () => { forget(); go({ name: 'home' }, true); };

  return (
    <Screen>
      <Back />
      <h1 style={{ margin: '24px 0 20px' }}>{has ? `${money(tag!.reward)} is waiting for the finder` : tag ? `Lock a reward for ${yours(tag.name).replace(/^Your/, 'your')}` : 'Lock a reward'}</h1>
      <section className="glass" data-glass="0.5" style={{ padding: '20px 18px 18px' }}>
        <label style={{ display: 'block' }}>
          <span style={{ fontSize: '15px' }}>{has ? 'Add to it' : 'Whoever returns it gets'}</span>
          <span className="money amount">$<input inputMode="decimal" value={amount} aria-label="Reward in dollars" style={{ width: `${Math.max(1, amount.length) + 0.4}ch` }} onInput={(e) => setAmount(e.currentTarget.value.replace(/[^\d.]/g, '').replace(/(\.\d\d).*/, '$1').slice(0, 7))} /></span>
        </label>
        <div className="pair" style={{ marginBottom: '16px' }}>
          {['5', '10', '20'].map((n) => (
            <button key={n} className="button" aria-pressed={amount === n} onClick={() => setAmount(n)}>${n}</button>
          ))}
        </div>
        <p className="locked"><Lock size={18} strokeWidth={1.7} /> <span>Nobody finds it? You take it all back. We never hold it and there's no fee.</span></p>
      </section>
      <p className="soft small" style={{ margin: '16px 0' }}>
        {balance === undefined ? 'Checking your money…' : `You have ${money(balance)}`}
      </p>
      <div className="stack">
        {answer && <p className="problem">{answer}</p>}
        <Problem>{problem}</Problem>
        {short ? (
          <Main busy={busy} onClick={() => run('Getting test dollars…', async () => { await (await chain()).collect(me); await refresh(); })}>Get 50 free test dollars</Main>
        ) : (
          <Main busy={busy} disabled={units <= 0n || balance === undefined} onClick={() => run('Locking it…', async () => { await (await chain()).addReward(secret, units); finish(); })}>
            {has ? `Add ${money(units)}` : `Lock ${money(units)}`}
          </Main>
        )}
        {has && (
          <button className="button" data-glass="0.35" disabled={!!busy} onClick={() => run('Asking for it back…', async () => {
            const tags = await chain();
            await tags.takeBack(secret);
            const after = await tags.look(secret);
            if (after && after.reward > 0n) { forget(); setAnswer(`Someone says they have it, so the reward stays locked for them until ${day(after.claimEnds)}. No one new can claim it. Ask again after that.`); }
            else finish();
          })}>Take it all back</button>
        )}
      </div>
    </Screen>
  );
}
