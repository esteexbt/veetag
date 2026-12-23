import { useState } from 'preact/hooks';
import { behind, chain, money, spend, useDo, useLive } from '../state';
import { Main, Problem } from '../ui/Bits';
import { Screen } from '../ui/Screen';
import { Gap } from '../ui/Top';

export function Money({ me }: { me: string }) {
  const { value: balance } = useLive(async () => (await chain()).balance(me), 8000, [me], 'balance');
  const [sending, setSending] = useState(false);
  const [to, setTo] = useState('');
  const [amount, setAmount] = useState('');
  const [done, setDone] = useState('');
  const { busy, problem, run, setProblem } = useDo();
  const units = BigInt(Math.round((Number(amount) || 0) * 100)) * 100_000n;
  const send = () => {
    const address = to.trim().toUpperCase();
    if (!/^[CG][A-Z2-7]{55}$/.test(address)) return setProblem("That isn't a Stellar address. It starts with G or C and has 56 letters and numbers.");
    if (balance !== undefined && units > balance) return setProblem("You don't have that much.");
    run('Sending…', async () => {
      const { done } = await (await chain()).sendMoney(me, address, units);
      behind(done, spend(units), 'Sending…', 'Sent');
      setSending(false); setTo(''); setAmount('');
    });
  };
  return (
    <Screen>
      <Gap />
      <h1>Your money</h1>
      <section className="glass" data-glass="0.64">
        <p className="money" style={{ fontSize: '64px', margin: '0 0 12px -2px' }}>{balance === undefined ? '$ …' : money(balance)}</p>
        {!sending && <p style={{ fontSize: '15px', marginBottom: '18px' }}>These are test dollars. They let you try everything, but they aren't worth real money.</p>}
        {sending ? (
          <>
            <label className="field"><span>Send to</span><input value={to} placeholder="A Stellar address" autoCapitalize="characters" spellcheck={false} onInput={(e) => setTo(e.currentTarget.value)} /></label>
            <label className="field"><span>How much</span><input inputMode="decimal" value={amount} placeholder="5" onInput={(e) => setAmount(e.currentTarget.value.replace(/[^\d.]/g, '').slice(0, 8))} /></label>
            <div className="pair">
              <button className="button" disabled={!!busy} onClick={() => setSending(false)}>Cancel</button>
              <Main busy={busy} disabled={units <= 0n || !to} onClick={send}>Send {units > 0n ? money(units) : ''}</Main>
            </div>
          </>
        ) : (
          <div className="pair">
            <button className="button" disabled={!balance || !!busy} onClick={() => { setDone(''); setSending(true); }}>Send</button>
            <Main busy={busy} onClick={() => run('Waiting…', async () => {
              setDone('');
              try {
                const { sent, done } = await (await chain()).collect(me);
                behind(done, spend(-50n * 10_000_000n), 'Getting it…', 'Here it is', sent);
              } catch (error) {
                if (/Contract, #1\)/.test(String((error as Error).message))) return setDone("You've had today's $50. Come back tomorrow.");
                throw error;
              }
            })}>Get $50</Main>
          </div>
        )}
        {done && <p style={{ marginTop: '14px', fontSize: '15px' }} role="status">{done}</p>}
        <Problem>{problem}</Problem>
      </section>
      <div className="room" />
    </Screen>
  );
}
