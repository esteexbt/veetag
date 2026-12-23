import { Lock } from 'lucide-preact';
import { useState } from 'preact/hooks';
import { chain, claims, day, dropLocalClaim, go, keepClaim, money, useDo, useLive } from '../state';
import { Bar, Main, Problem } from '../ui/Bits';
import { Chat } from '../ui/Chat';
import { Screen } from '../ui/Screen';
import { Paid } from './Paid';
import { useSignIn } from './Welcome';

const steps = ['Tell the owner where you are', 'Meet somewhere busy', 'Hand it over once your phone says Paid'];

/** What a stranger sees when they scan a sticker. */
export function Found({ me, secret }: { me: string | null; secret: string }) {
  const { value, problem: offline, refresh } = useLive(async () => ({ tag: await (await chain()).look(secret) }), 4000, [secret]);
  const [telling, setTelling] = useState(false);
  const [message, setMessage] = useState('');
  const [sure, setSure] = useState(false);
  const { busy, problem, run } = useDo();
  const sign = useSignIn();
  const claim = claims().find((c) => c.secret === secret);

  if (!value) {
    return (
      <Screen>
        <Bar />
        <h1 style={{ margin: '34px 0 26px' }}>{offline || 'Looking this up…'}</h1>
        <section className="glass" data-glass="0.5" style={{ height: '220px' }} aria-busy="true" />
      </Screen>
    );
  }
  const { tag } = value;
  const home = () => go({ name: 'home' }, true);

  if (claim && tag && tag.returns > claim.returns) {
    return (
      <Paid
        amount={BigInt(claim.reward)}
        words="You can hand it over now."
        onDone={() => { dropLocalClaim(secret); home(); }}
        onMoney={() => { dropLocalClaim(secret); go({ name: 'money' }, true); }}
      />
    );
  }
  if (!tag) {
    return (
      <Screen>
        <Bar />
        <h1 style={{ margin: '34px 0 26px' }}>This tag isn't in use</h1>
        <section className="glass" data-glass="0.5" style={{ padding: '22px' }}><p>The owner may have deleted it. If you just printed it, wait a few seconds and scan again.</p></section>
        <div className="stack"><button className="button main" onClick={home}>Open Veetag</button></div>
      </Screen>
    );
  }
  if (tag.owner === me) {
    return (
      <Screen>
        <Bar />
        <h1 style={{ margin: '34px 0 26px' }}>This one is yours</h1>
        <section className="glass" data-glass="0.5" style={{ padding: '22px' }}><p>The sticker works. Anyone else who scans it can tell you they found it.</p></section>
        <div className="stack">
          <button className="button main" onClick={() => go({ name: 'tag', secret }, true)}>See this tag</button>
          <button className="button" data-glass="0.35" onClick={home}>All my things</button>
        </div>
      </Screen>
    );
  }

  const running = tag.claimEnds > Date.now() / 1000;
  if (me && tag.finder === me) {
    // Remember what is owed, so this page can say Paid even after a restart.
    if (!claim || claim.returns !== tag.returns || claim.reward !== String(tag.reward))
      keepClaim({ secret, returns: tag.returns, reward: String(tag.reward) });
    return (
      <Screen>
        <Bar />
        <h1 style={{ margin: '34px 0 20px' }}>{tag.reward > 0n ? "Don't hand it over until this says Paid" : 'The owner has been told'}</h1>
        <section className="glass" data-glass="0.5" style={{ padding: '18px 16px 16px' }}>
          {tag.reward > 0n && (
            <>
              <p className="money" style={{ fontSize: '52px', margin: '2px 4px 8px' }}>{money(tag.reward)}</p>
              <p style={{ fontSize: '15px', margin: '0 4px 14px' }}>
                {running ? `Locked for you until ${day(tag.claimEnds)}.` : 'Your three days are over, so the owner can take it back now. They can still pay you.'}
              </p>
            </>
          )}
          <Chat me={me} secret={secret} owner={false} />
        </section>
        <div style={{ display: 'grid', justifyItems: 'center', marginTop: '12px' }}>
          {sure ? (
            <Main busy={busy} onClick={() => run('Cancelling…', async () => { await (await chain()).dropClaim(secret); dropLocalClaim(secret); await refresh(); })}>Yes, I can't return it</Main>
          ) : (
            <button className="link" onClick={() => setSure(true)}>I can't return it</button>
          )}
          <Problem>{problem}</Problem>
        </div>
      </Screen>
    );
  }
  if (tag.finder && running) {
    return (
      <Screen>
        <Bar />
        <h1 style={{ margin: '34px 0 26px' }}>Someone has already said they have this</h1>
        <section className="glass" data-glass="0.5" style={{ padding: '22px' }}><p>If you're the one holding it, scan again after {day(tag.claimEnds)}. That's when their claim runs out.</p></section>
      </Screen>
    );
  }

  const tell = () => run('Telling the owner…', async () => {
    await (await chain()).found(secret, me!, message.trim());
    keepClaim({ secret, returns: tag.returns, reward: String(tag.reward) });
    await refresh();
  });
  const rewarded = tag.reward > 0n;
  return (
    <Screen>
      <Bar />
      <h1 style={{ margin: '34px 0 26px' }}>{rewarded ? 'This is lost. Its owner wants it back.' : 'You found something someone cares about'}</h1>
      <section className="glass" data-glass="0.5" style={{ padding: '26px 22px 22px' }}>
        {rewarded ? (
          <>
            <p style={{ fontSize: '15px' }}>Return it and you get</p>
            <p className="money" style={{ fontSize: '76px', margin: '10px 0 18px -3px' }}>{money(tag.reward)}</p>
            <p className="locked line"><Lock size={18} strokeWidth={1.7} /> <span>The money is already set aside. Once you say you found it, the owner can't take it back for 3 days.</span></p>
          </>
        ) : (
          <p>The owner may not know it's missing yet. Tell them you have it, and they can still add a reward.</p>
        )}
      </section>

      {telling && me ? (
        <label className="field" style={{ marginTop: '18px' }}>
          <span>Where can they meet you?</span>
          <textarea rows={2} maxLength={220} value={message} placeholder="I picked it up on the bus. I'm at the shop by the bridge until 6." onInput={(e) => setMessage(e.currentTarget.value)} />
          <small className="soft">Only the owner can read this, unless someone else has scanned this same sticker.</small>
        </label>
      ) : (
        <ol className="steps">
          {steps.map((step, i) => <li key={step}><span className="round">{i + 1}</span>{step}</li>)}
        </ol>
      )}

      <div className="stack">
        <Problem>{problem || sign.problem}</Problem>
        {!telling ? (
          <Main onClick={() => setTelling(true)}>I found it</Main>
        ) : me ? (
          <Main busy={busy} onClick={tell}>Tell the owner</Main>
        ) : (
          <>
            <Main busy={sign.busy} onClick={sign.signUp}>Continue with my fingerprint</Main>
            <button className="button" data-glass="0.35" disabled={!!sign.busy} onClick={sign.signIn}>I already have an account</button>
          </>
        )}
        <p className="soft small">{telling && !me ? 'This makes a wallet for your reward. No password, no form.' : 'Free, with nothing to install'}</p>
      </div>
    </Screen>
  );
}
