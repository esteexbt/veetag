import { Lock } from 'lucide-preact';
import { useState } from 'preact/hooks';
import { behind, chain, day, edit, goHome, money, now, spend, useDo, useLive, useTags, yours } from '../state';
import { offerBell } from '../ring/bell';
import { Back, Main, Problem } from '../ui/Bits';
import { Screen } from '../ui/Screen';

export function Lost({ me, secret }: { me: string; secret: string }) {
  const tag = useTags(me).value?.tags.find((t) => t.secret === secret);
  const { value: balance } = useLive(async () => (await chain()).balance(me), 15000, [me], 'balance');
  const [amount, setAmount] = useState('10');
  const [answer, setAnswer] = useState('');
  const { busy, problem, run } = useDo();
  const units = BigInt(Math.round((Number(amount) || 0) * 100)) * 100_000n;
  const short = balance !== undefined && units > balance;
  const has = (tag?.reward ?? 0n) > 0n;
  const lock = async () => {
    const { done } = await (await chain()).addReward(me, secret, units);
    const back = [spend(units), edit(secret, { reward: (tag?.reward ?? 0n) + units, closing: false })];
    goHome();
    behind(done, () => back.forEach((undo) => undo()), 'Locking…', 'Locked');
    offerBell('Get a notification the moment someone finds it, and when they write to you.');
  };
  const collect = async () => {
    const { sent, done } = await (await chain()).collect(me);
    behind(done, spend(-50n * 10_000_000n), 'Getting it…', 'Here it is', sent);
  };
  const takeBack = async () => {
    const { done } = await (await chain()).takeBack(secret);
    if (tag!.finder && tag!.claimEnds > now()) {
      behind(done, edit(secret, { closing: true }), 'Asking…');
      setAnswer(`Someone says they have it, so the reward stays locked for them until ${day(tag!.claimEnds)}. No one new can claim it. Ask again after that.`);
      return;
    }
    const back = [spend(-tag!.reward), edit(secret, { reward: 0n, finder: undefined, closing: false })];
    goHome();
    behind(done, () => back.forEach((undo) => undo()), 'Returning…', 'Returned');
  };

  return (
    <Screen>
      <Back />
      <h1>{has ? `${money(tag!.reward)} is waiting for the finder` : tag ? `Lock a reward for ${yours(tag.name).replace(/^Your/, 'your')}` : 'Lock a reward'}</h1>
      <section className="glass" data-glass="0.64">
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
          <Main busy={busy} onClick={() => run('Waiting for you…', collect)}>Get 50 free test dollars</Main>
        ) : (
          <Main busy={busy} disabled={units <= 0n || balance === undefined} onClick={() => run('Waiting for you…', lock)}>
            {has ? `Add ${money(units)}` : `Lock ${money(units)}`}
          </Main>
        )}
        {has && (
          <button className="button" data-glass="0.35" disabled={!!busy} onClick={() => run('Waiting for you…', takeBack)}>Take it all back</button>
        )}
      </div>
    </Screen>
  );
}
