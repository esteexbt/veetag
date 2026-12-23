import { Logo } from '../ui/Logo.tsx';
import { Screen } from '../ui/Screen.tsx';
import { money } from '../words.ts';

type Props = { amount: bigint; words: string; waiting?: boolean; onDone?: () => void; onMoney?: () => void };

/** The whole screen says it, so it can be read across a table. */
export const Paid = ({ amount, words, waiting = false, onDone, onMoney }: Props) => (
  <Screen deep>
    <header className="bar">
      <Logo />
    </header>
    <div className="paid">
      {/* A new one each time, so the change is seen. */}
      <p key={String(waiting)} className="word-paid">
        {waiting ? 'Paying' : 'Paid'}
      </p>
      <p className="money">{money(amount)}</p>
      <h1>{words}</h1>
    </div>
    <div className="choices">
      {onDone && (
        <button className="button main" onClick={onDone}>
          Done
        </button>
      )}
      {onMoney && (
        <button className="button" data-glass="0.1" onClick={onMoney}>
          See my money
        </button>
      )}
    </div>
  </Screen>
);
