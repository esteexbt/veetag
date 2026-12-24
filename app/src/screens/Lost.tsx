import { Lock } from 'lucide-preact';
import { useState } from 'preact/hooks';
import type { Mine } from '../chain/index.ts';
import { behind } from '../live.ts';
import { goHome } from '../nav.ts';
import { useDo } from '../problems.ts';
import { offerBell } from '../ring/bell.ts';
import { chain, collect, edit, isFound, markMissing, now, spend, useBalance, useTag } from '../things.ts';
import { Back, Main, Problem } from '../ui/Bits.tsx';
import { Button } from '../ui/Button.tsx';
import { Dollars } from '../ui/Dollars.tsx';
import { beside } from '../ui/icons.ts';
import { Screen } from '../ui/Screen.tsx';
import { day, money, toUnits, yours } from '../words.ts';

/** Several changes on screen that belong together, undone together. */
const all = (undos: (() => void)[]) => () => {
  for (const undo of undos) undo();
};

async function lock(me: string, { secret, reward }: Mine, units: bigint) {
  const { done } = await (await chain()).addReward(me, secret, units);
  const undo = all([spend(units), edit(secret, { reward: reward + units, closing: false })]);
  goHome();
  behind(done, { undo, busy: 'Locking…', good: 'Locked' });
  offerBell('Get a notification the moment someone finds it, and when they write to you.');
}

/** The tag works without one: whoever scans it can still reach them. */
function noReward(tag: Mine) {
  markMissing(tag);
  goHome();
  offerBell('Get a notification the moment someone finds it, and when they write to you.');
}

/** Gives words to show when a finder's three days are still running, and the money has to wait. */
async function takeBack({ secret, reward, finder, isBack, claimEnds }: Mine): Promise<string> {
  const { done } = await (await chain()).takeBack(secret);
  if (finder && claimEnds > now()) {
    behind(done, { undo: edit(secret, { closing: true }), busy: 'Asking…' });
    if (isBack) return `The last return is still closing, so your money is free on ${day(claimEnds)}. Ask again then.`;
    return `Someone says they have it, so the reward stays locked for them until ${day(claimEnds)}. No one new can claim it. Ask again after that.`;
  }
  const undo = all([spend(-reward), edit(secret, { reward: 0n, finder: undefined, closing: false })]);
  goHome();
  behind(done, { undo, busy: 'Returning…', good: 'Returned' });
  return '';
}

export function Lost({ me, secret }: { me: string; secret: string }) {
  const tag = useTag(me, secret);
  const balance = useBalance(me);
  const [amount, setAmount] = useState('10');
  const [answer, setAnswer] = useState('');
  const { busy, problem, run } = useDo();
  if (!tag)
    return (
      <Screen>
        <Back />
        <h1>Lock a reward</h1>
      </Screen>
    );

  const units = toUnits(amount);
  const short = balance !== undefined && units > balance;
  const has = tag.reward > 0n;
  return (
    <Screen>
      <Back />
      <h1>{has ? `${money(tag.reward)} is waiting for the finder` : `Add a reward for ${yours(tag.name, 'your')}?`}</h1>
      <section className="glass" data-glass="0.64">
        {/* biome-ignore lint/a11y/noLabelWithoutControl: the field is inside Dollars */}
        <label className="block">
          <span className="note">{has ? 'Add to it' : 'Whoever returns it gets'}</span>
          <Dollars value={amount} label="Reward in dollars" onInput={setAmount} />
        </label>
        <div className="pair amounts">
          {['5', '10', '20'].map((n) => (
            <Button key={n} className="button" aria-pressed={amount === n} onClick={() => setAmount(n)}>
              ${n}
            </Button>
          ))}
        </div>
        <p className="locked">
          <Lock {...beside} />
          <span>
            {has
              ? "Nobody finds it? You take it all back. We never hold it and there's no fee."
              : "It's up to you. They only get it when you have your item, and if nobody finds it you take it back."}
          </span>
        </p>
      </section>
      <p className="soft small under">
        {balance === undefined ? 'Checking your money…' : `You have ${money(balance)}`}
      </p>
      <div className="stack">
        {answer && <p className="problem">{answer}</p>}
        <Problem>{problem}</Problem>
        {short ? (
          <Main busy={busy} onClick={() => run(() => collect(me))}>
            Get 50 free test dollars
          </Main>
        ) : (
          <Main busy={busy} disabled={!units || balance === undefined} onClick={() => run(() => lock(me, tag, units))}>
            {has ? 'Add' : 'Lock'} {money(units)}
          </Main>
        )}
        {!has && !tag.missing && !isFound(tag) && (
          <Button className="button" data-glass="0.35" disabled={!!busy} onClick={() => noReward(tag)}>
            No reward for now
          </Button>
        )}
        {has && (
          <Button
            className="button"
            data-glass="0.35"
            disabled={!!busy}
            onClick={() => run(async () => setAnswer(await takeBack(tag)))}
          >
            Take it all back
          </Button>
        )}
      </div>
    </Screen>
  );
}
