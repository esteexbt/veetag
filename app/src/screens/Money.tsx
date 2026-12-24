import { useState } from 'preact/hooks';
import { useDo } from '../problems.ts';
import { collect, useBalance, useHistory, useTags } from '../things.ts';
import { Main, Problem } from '../ui/Bits.tsx';
import { Button } from '../ui/Button.tsx';
import { Moves } from '../ui/Moves.tsx';
import { Rolling } from '../ui/Rolling.tsx';
import { Screen } from '../ui/Screen.tsx';
import { Gap } from '../ui/Top.tsx';
import { Send } from './Send.tsx';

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
        <p className="money large">{balance === undefined ? '$ …' : <Rolling units={balance} />}</p>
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
      {sending && <Send me={me} balance={balance} onClose={() => setSending(false)} />}
    </Screen>
  );
}
