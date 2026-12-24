import { useState } from 'preact/hooks';
import { Told } from '../errors.ts';
import { behind } from '../live.ts';
import { useDo } from '../problems.ts';
import { chain, collect, spend, useBalance, useHistory, useTags } from '../things.ts';
import { Main, Problem } from '../ui/Bits.tsx';
import { Button } from '../ui/Button.tsx';
import { Moves } from '../ui/Moves.tsx';
import { Screen } from '../ui/Screen.tsx';
import { Gap } from '../ui/Top.tsx';
import { amountIn, money, toUnits } from '../words.ts';

const ADDRESS = /^[CG][A-Z2-7]{55}$/;

async function send(me: string, to: string, units: bigint, balance = 0n) {
  if (!ADDRESS.test(to))
    throw new Told("That isn't a Stellar address. It starts with G or C and has 56 letters and numbers.");
  if (units > balance) throw new Told("You don't have that much.");
  const { done } = await (await chain()).sendMoney(me, to, units);
  behind(done, { undo: spend(units), busy: 'Sending…', good: 'Sent' });
}

/** Where to, and how much. */
function SendForm({ me, balance, onClose }: { me: string; balance?: bigint; onClose: () => void }) {
  const [to, setTo] = useState('');
  const [amount, setAmount] = useState('');
  const { busy, problem, run } = useDo();
  const units = toUnits(amount);
  const onSend = () =>
    run(async () => {
      await send(me, to.trim().toUpperCase(), units, balance);
      onClose();
    }, 'Sending…');
  return (
    <>
      <label className="field">
        <span>Send to</span>
        <input
          value={to}
          placeholder="A Stellar address"
          autoCapitalize="characters"
          spellcheck={false}
          onInput={(event) => setTo(event.currentTarget.value)}
        />
      </label>
      <label className="field">
        <span>How much</span>
        <input
          inputMode="decimal"
          value={amount}
          placeholder="5"
          onInput={(event) => setAmount(amountIn(event.currentTarget.value))}
        />
      </label>
      <Problem>{problem}</Problem>
      <div className="pair">
        <Button className="button" disabled={!!busy} onClick={onClose}>
          Cancel
        </Button>
        <Main busy={busy} disabled={!units || !to} onClick={onSend}>
          Send {units ? money(units) : ''}
        </Main>
      </div>
    </>
  );
}

export function Money({ me }: { me: string }) {
  const balance = useBalance(me);
  const moves = useHistory(me);
  const tags = useTags(me).value?.tags ?? [];
  const [sending, setSending] = useState(false);
  const { busy, problem, run } = useDo();
  return (
    <Screen>
      <Gap />
      <h1>Your money</h1>
      <section className="glass" data-glass="0.64">
        <p className="money large">{balance === undefined ? '$ …' : money(balance)}</p>
        {sending ? (
          <SendForm me={me} balance={balance} onClose={() => setSending(false)} />
        ) : (
          <>
            <p className="note gap">
              These are test dollars. They let you try everything, but they aren't worth real money.
            </p>
            <Problem>{problem}</Problem>
            <div className="pair">
              <Button className="button" disabled={!balance || !!busy} onClick={() => setSending(true)}>
                Send
              </Button>
              <Main busy={busy} onClick={() => run(() => collect(me), 'Waiting…')}>
                Get $50
              </Main>
            </div>
          </>
        )}
      </section>
      {!!moves?.length && (
        <>
          <div className="over">
            <h2>History</h2>
          </div>
          <Moves moves={moves} tags={tags} />
        </>
      )}
      <div className="room" />
    </Screen>
  );
}
