import { Logo } from '../ui/Logo';
import { Screen } from '../ui/Screen';

export function Paid({ amount, words, waiting = false, onDone, onMoney }: { amount: bigint; words: string; waiting?: boolean; onDone?: () => void; onMoney?: () => void }) {
  return (
    <Screen deep>
      <header className="bar"><Logo /></header>
      <div style={{ margin: 'auto 0' }}>
        <p key={`${waiting}`} style={{ fontSize: '92px', fontWeight: 300, letterSpacing: '-0.06em', lineHeight: 1, marginLeft: '-5px' }}>{waiting ? 'Paying' : 'Paid'}</p>
        <p className="money" style={{ fontSize: '40px', margin: '14px 0 30px' }}>${(Number(amount) / 1e7).toFixed(2)}</p>
        <h1>{words}</h1>
      </div>
      <div style={{ display: 'grid', gap: '10px' }}>
        {onDone && <button className="button main" onClick={onDone}>Done</button>}
        {onMoney && <button className="button" data-glass="0.1" onClick={onMoney}>See my money</button>}
      </div>
    </Screen>
  );
}
