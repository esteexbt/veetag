import { useEffect } from 'preact/hooks';
import { feel } from '../feel.ts';
import { Button } from '../ui/Button.tsx';
import { Logo } from '../ui/Logo.tsx';
import { Rolling } from '../ui/Rolling.tsx';
import { Screen } from '../ui/Screen.tsx';
import { money } from '../words.ts';

type Props = { amount: bigint; words: string; waiting?: boolean; onDone?: () => void; onMoney?: () => void };

/** The whole screen says it, so it can be read across a table, and felt without looking. */
export function Paid({ amount, words, waiting = false, onDone, onMoney }: Props) {
  useEffect(() => {
    if (!waiting) feel('paid');
  }, [waiting]);
  return (
    <Screen deep>
      <header className="bar">
        <Logo />
      </header>
      <div className="paid">
        {/* A new one each time, so the change is seen. */}
        <p key={String(waiting)} className="word-paid">
          {waiting ? 'Paying' : 'Paid'}
        </p>
        <p className="money">{waiting ? money(amount) : <Rolling units={amount} rollIn />}</p>
        <h1>{words}</h1>
      </div>
      <div className="choices">
        {onDone && (
          <Button className="button main" onClick={onDone}>
            Done
          </Button>
        )}
        {onMoney && (
          <Button className="button" data-glass="0.1" onClick={onMoney}>
            See my money
          </Button>
        )}
      </div>
    </Screen>
  );
}
