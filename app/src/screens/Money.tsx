import { useState } from 'preact/hooks';
import { chain, money, useDo, useLive } from '../state';
import { Bar, Main, Problem } from '../ui/Bits';
import { Nav } from '../ui/Nav';
import { Screen } from '../ui/Screen';

export function Money({ me }: { me: string }) {
  const { value: balance, refresh } = useLive(async () => (await chain()).balance(me), 8000, [me]);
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
      await (await chain()).sendMoney(me, address, units);
      await refresh();
      setSending(false); setTo(''); setAmount('');
      setDone('Sent.');
    });
  };
  return (
    <Screen>
      <Bar account />
      <h1 style={{ margin: '30px 0 18px' }}>Your money</h1>
      <section className="glass" data-glass="0.5" style={{ padding: '24px 20px 20px' }}>
        <p className="money" style={{ fontSize: '64px', margin: '0 0 12px -2px' }}>{balance === undefined ? '$ …' : money(balance)}</p>
        <p style={{ fontSize: '15px', marginBottom: '18px' }}>These are test dollars. They let you try everything, but they aren't worth real money.</p>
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
            <Main busy={busy} onClick={() => run('Getting it…', async () => {
              setDone('');
              try { await (await chain()).collect(me); } catch (error) {
                if (/Contract, #1\)/.test(String((error as Error).message))) { setDone("You've had today's $50. Come back tomorrow."); return; }
                throw error;
              }
              await refresh();
            })}>Get $50</Main>
          </div>
        )}
        {done && <p style={{ marginTop: '14px', fontSize: '15px' }} role="status">{done}</p>}
        <Problem>{problem}</Problem>
      </section>
      <div style={{ height: '88px', flex: 'none' }} />
      <Nav here="money" />
    </Screen>
  );
}
