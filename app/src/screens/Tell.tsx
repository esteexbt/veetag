import { Lock } from 'lucide-preact';
import { useState } from 'preact/hooks';
import type { State } from '../chain/index.ts';
import { put } from '../kept.ts';
import { behind, later } from '../live.ts';
import { ownerAnswers } from '../practice.ts';
import { useDo } from '../problems.ts';
import { hangHere, offerBell } from '../ring/bell.ts';
import { chain, dropClaim, editScan, keepClaim, now, talkName, WINDOW } from '../things.ts';
import { Bar, Main, Problem } from '../ui/Bits.tsx';
import { beside } from '../ui/icons.ts';
import { Screen } from '../ui/Screen.tsx';
import { money } from '../words.ts';
import { Join } from './SignIn.tsx';

type Props = { me: string | null; secret: string; id: string; tag: State };

const stepsFor = (rewarded: boolean) => [
  'Tell the owner where you are',
  'Meet somewhere busy',
  rewarded ? 'Hand it over once your phone says Paid' : 'Give it back to them',
];

/** Says they have it. The page moves on at once, and goes back if Stellar says no. */
async function tellOwner({ secret, id, tag }: Props, me: string, text: string) {
  const { found, ring } = await chain();
  const { sent, done } = await found(secret, me, text);
  const claim = tag.claims + 1;
  keepClaim({ secret, returns: tag.returns, reward: String(tag.reward) });
  const putBack = editScan(secret, { finder: me, claimEnds: now() + WINDOW, claims: claim });
  const notes = text ? [{ fromOwner: false, at: now(), text }] : [];
  put(talkName(id, claim), { finder: me, notes, open: true, paid: 0n, paidAt: 0, reward: tag.reward });
  const undo = () => {
    putBack();
    dropClaim(secret);
  };
  behind(done, { undo, busy: 'Telling them…', good: 'They know' });
  later(sent, () => ring({ id, claim }, me, { kind: 'found', text }, secret));
  later(done, () => hangHere(me, { id, claim }));
  if (tag.practice) later(sent, () => ownerAnswers(secret));
  else offerBell('Get a notification when the owner replies.');
}

/** What a stranger sees when they scan the sticker on a lost thing. */
export function Tell(props: Props) {
  const { me, tag } = props;
  const [telling, setTelling] = useState(false);
  const [message, setMessage] = useState('');
  const { busy, problem, run } = useDo();
  const rewarded = tag.reward > 0n;
  const asking = telling && !!me; // One question on the page, so nothing else talks over it.
  return (
    <Screen>
      <Bar home={!!me} />
      <h1>{rewarded ? 'This is lost. Its owner wants it back.' : 'You found something someone cares about'}</h1>
      <section className="glass" data-glass="0.64">
        {rewarded ? (
          <>
            <p className="note">Return it and you get</p>
            <p className={`money giant${asking ? ' alone' : ''}`}>{money(tag.reward)}</p>
            {!asking && (
              <p className="locked line">
                <Lock {...beside} />
                <span>
                  The money is already set aside. Once you say you found it, the owner can't take it back for 3 days.
                </span>
              </p>
            )}
          </>
        ) : (
          <p>Tell the owner you have it. You can chat here and agree where to meet, without sharing your number.</p>
        )}
      </section>

      {!telling && (
        <ol className="steps">
          {stepsFor(rewarded).map((step, i) => (
            <li key={step}>
              <span className="round">{i + 1}</span>
              {step}
            </li>
          ))}
        </ol>
      )}
      {asking && (
        <label className="field below-card">
          <span>Where can they meet you?</span>
          <textarea
            rows={1}
            maxLength={220}
            value={message}
            placeholder="The shop by the bridge"
            onInput={(event) => setMessage(event.currentTarget.value)}
          />
          <small className="soft">Only the owner can read this.</small>
        </label>
      )}

      <div className="stack">
        {telling && !me ? (
          <Join why={rewarded ? 'This makes a wallet for your reward.' : 'This is how the owner can reply to you.'} />
        ) : (
          <>
            <Problem>{problem}</Problem>
            {asking ? (
              <Main busy={busy} onClick={() => run(() => tellOwner(props, me, message.trim()))}>
                Tell the owner
              </Main>
            ) : (
              <>
                <Main onClick={() => setTelling(true)}>I found it</Main>
                <p className="soft tiny">
                  {tag.practice ? 'A practice bag. Nobody really lost it.' : 'Free, with nothing to install'}
                </p>
              </>
            )}
          </>
        )}
      </div>
    </Screen>
  );
}
