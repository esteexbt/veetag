import { Lock } from 'lucide-preact';
import { useEffect, useState } from 'preact/hooks';
import type { State } from '../chain/tags';
import { WINDOW, behind, chain, claims, day, dropLocalClaim, go, goHome, keepClaim, money, now, put, putHomeBehind, talkName, useDo, useLive, writing } from '../state';
import { hangHere, offerBell } from '../ring/bell';
import { Ask } from '../ui/Ask';
import { Bar, Main, Privacy, Problem, Terms } from '../ui/Bits';
import { LiveChat } from '../ui/Chat';
import { Screen } from '../ui/Screen';
import { Paid } from './Paid';
import { useSignIn } from './Welcome';

const steps = ['Tell the owner where you are', 'Meet somewhere busy', 'Hand it over once your phone says Paid'];

/** What a stranger sees when they scan a sticker. */
export function Found({ me, secret }: { me: string | null; secret: string }) {
  const { value, problem: offline } = useLive(async () => { const { look, nameOf } = await chain(); return { tag: await look(secret), id: nameOf(secret) }; }, 4000, [secret], `look ${secret}`);
  const [telling, setTelling] = useState(false);
  const [message, setMessage] = useState('');
  const [sure, setSure] = useState(false);
  const { busy, problem, run } = useDo();
  const sign = useSignIn();
  const claim = claims().find((c) => c.secret === secret);
  const mine = !!me && value?.tag?.finder === me;
  useEffect(() => { if (mine) putHomeBehind(); }, [mine]);

  if (!value) {
    return (
      <Screen>
        <Bar home={!!me} />
        <h1>{offline || 'Looking this up…'}</h1>
        <section className="glass" data-glass="0.64" style={{ height: '220px' }} aria-busy="true" />
      </Screen>
    );
  }
  const { tag } = value;
  const show = (change: Partial<State>) => {
    put(`look ${secret}`, { ...value, tag: { ...tag, ...change } });
    return () => put(`look ${secret}`, value);
  };
  const home = () => goHome();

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
        <Bar home={!!me} />
        <h1>This tag isn't in use</h1>
        <section className="glass" data-glass="0.64"><p>The owner may have deleted it. If you just printed it, wait a few seconds and scan again.</p></section>
        <div className="stack"><button className="button main" onClick={home}>Open Veetag</button></div>
      </Screen>
    );
  }
  if (tag.owner === me) {
    return (
      <Screen>
        <Bar home={!!me} />
        <h1>This one is yours</h1>
        <section className="glass" data-glass="0.64"><p>The sticker works. Anyone else who scans it can tell you they found it.</p></section>
        <div className="stack">
          <button className="button main" onClick={() => go({ name: 'tag', secret }, true)}>See this tag</button>
          <button className="button" data-glass="0.35" onClick={home}>All my things</button>
        </div>
      </Screen>
    );
  }

  const giveUp = () => run('Waiting for you…', async () => {
    const tags = await chain();
    const { done } = await tags.dropClaim(secret);
    done.then(() => tags.ring(value.id, tag.claims, me!, { kind: 'drop' }, secret)).catch(console.error);
    const undo = show({ finder: undefined, claimEnds: 0 });
    dropLocalClaim(secret);
    behind(done, undo, 'Telling them…');
  });
  const running = tag.claimEnds > Date.now() / 1000;
  if (me && tag.finder === me) {
    // Remember what is owed, so this page can say Paid even after a restart.
    if (!claim || claim.returns !== tag.returns || claim.reward !== String(tag.reward))
      keepClaim({ secret, returns: tag.returns, reward: String(tag.reward) });
    return (
      <Screen>
        <Bar home={!!me} />
        <h1>{tag.reward > 0n ? "Don't hand it over until this says Paid" : 'The owner has been told'}</h1>
        <section className="glass owed" data-glass="0.64">
          {tag.reward > 0n && (
            <>
              <p className="money" style={{ fontSize: '52px', margin: '0 0 8px -2px' }}>{money(tag.reward)}</p>
              <p style={{ fontSize: '15px', margin: '0 0 16px' }}>
                {writing() ? 'Locking it for you…' : running ? `Locked for you until ${day(tag.claimEnds)}.` : 'Your three days are over, so the owner can take it back now. They can still pay you.'}
              </p>
            </>
          )}
          <LiveChat me={me} id={value.id} claim={tag.claims} owner={false} />
        </section>
        <div style={{ display: 'grid', justifyItems: 'center', marginTop: '12px' }}>
          <button className="link" disabled={!!busy} onClick={() => setSure(true)}>{busy || "I can't return it"}</button>
          {sure && (
            <Ask title="Can't return it?" yes="Tell them" no="I still can" onNo={() => setSure(false)} onYes={() => { setSure(false); giveUp(); }}>
              You give up the reward, and someone else can say they found it.
            </Ask>
          )}
          <Problem>{problem}</Problem>
        </div>
      </Screen>
    );
  }
  if (tag.finder && running) {
    return (
      <Screen>
        <Bar home={!!me} />
        <h1>Someone has already said they have this</h1>
        <section className="glass" data-glass="0.64"><p>If you're the one holding it, scan again after {day(tag.claimEnds)}. That's when their claim runs out.</p></section>
      </Screen>
    );
  }

  const tell = () => run('Waiting for you…', async () => {
    const note = message.trim();
    const tags = await chain();
    const { done } = await tags.found(secret, me!, note);
    keepClaim({ secret, returns: tag.returns, reward: String(tag.reward) });
    const claim = tag.claims + 1;
    const undo = show({ finder: me!, claimEnds: now() + WINDOW, claims: claim });
    put(talkName(value.id, claim), { finder: me!, notes: note ? [{ fromOwner: false, at: now(), text: note }] : [], open: true, paid: 0n, paidAt: 0 });
    behind(done, () => { undo(); dropLocalClaim(secret); }, 'Telling them…', 'They know');
    done.then(() => Promise.all([tags.ring(value.id, claim, me!, { kind: 'found', text: note }, secret), hangHere({ id: value.id, claim })])).catch(console.error);
    offerBell('Get a notification when the owner replies.');
  });
  const rewarded = tag.reward > 0n;
  const asking = telling && !!me; // One question on the page, so nothing else talks over it.
  return (
    <Screen>
      <Bar home={!!me} />
      <h1>{rewarded ? 'This is lost. Its owner wants it back.' : 'You found something someone cares about'}</h1>
      <section className="glass" data-glass="0.64">
        {rewarded ? (
          <>
            <p style={{ fontSize: '15px' }}>Return it and you get</p>
            <p className="money" style={{ fontSize: '76px', margin: `10px 0 ${asking ? 4 : 18}px -3px` }}>{money(tag.reward)}</p>
            {!asking && <p className="locked line"><Lock size={18} strokeWidth={1.7} /> <span>The money is already set aside. Once you say you found it, the owner can't take it back for 3 days.</span></p>}
          </>
        ) : (
          <p>The owner may not know it's missing yet. Tell them you have it, and they can still add a reward.</p>
        )}
      </section>

      {telling && !me ? null : asking ? (
        <label className="field" style={{ marginTop: '18px' }}>
          <span>Where can they meet you?</span>
          <textarea rows={1} maxLength={220} value={message} placeholder="The shop by the bridge" onInput={(e) => setMessage(e.currentTarget.value)} />
          <small className="soft">Only the owner can read this.</small>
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
        {!asking && <p className="soft tiny">{telling ? <>This makes a wallet for your reward. By going on, you agree to our <Terms /> and <Privacy />.</> : 'Free, with nothing to install'}</p>}
      </div>
    </Screen>
  );
}
