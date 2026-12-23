import { Printer, Smartphone, X } from 'lucide-preact';
import { useEffect, useState } from 'preact/hooks';
import { chain, go, useDo, useLive, yours } from '../state';
import { Main, Problem } from '../ui/Bits';
import { KindIcon } from '../ui/kinds';
import { Logo } from '../ui/Logo';
import { Screen } from '../ui/Screen';
import { lockScreen, Sticker } from '../ui/Tag';
import { forget, mine } from './Home';

export const linkFor = (secret: string) => `${location.origin}/t#${secret}`;

export function TagPage({ me, secret, fresh }: { me: string; secret: string; fresh?: boolean }) {
  const { value: tag, problem: missing } = useLive(() => mine(me, secret), 60000, [secret]);
  const [sure, setSure] = useState(false);
  const { busy, problem, run } = useDo();
  const link = linkFor(secret);
  useEffect(() => () => document.body.classList.remove('printing'), []);
  if (missing && !tag) return <Screen><Problem>{missing}</Problem></Screen>;
  const title = !tag ? 'Your tag' : fresh ? `${yours(tag.name)}'s tag is ready` : tag.name;
  return (
    <>
      <Screen>
        <header className="bar">
          <Logo />
          <button className="round" data-glass="0.12" aria-label="Close" onClick={() => go({ name: 'home' }, true)}><X size={20} strokeWidth={1.6} /></button>
        </header>
        <h1 style={{ margin: '30px 0 18px' }}>{title}</h1>
        <section className="glass" data-glass="0.5" style={{ padding: '18px 18px 10px' }}>
          <Sticker link={link} />
          <div className="row" style={{ marginTop: '14px' }}>
            <span className="round"><KindIcon kind={tag?.kind ?? ''} /></span>
            <span><b>{tag?.name ?? '\u00a0'}</b><small>Prints 5 cm wide, just like this</small></span>
          </div>
        </section>
        <p className="soft small" style={{ margin: '18px 0' }}>
          {fresh ? "It's free. You only add a reward if you lose it." : 'Stick it where a stranger would look first.'}
        </p>
        <div className="stack">
          <Problem>{problem}</Problem>
          <button className="button main" onClick={() => print()}><Printer size={19} strokeWidth={1.7} /> Print it</button>
          <button className="button" data-glass="0.35" onClick={() => run('', () => lockScreen(link))}><Smartphone size={19} strokeWidth={1.7} /> Put it on my lock screen</button>
          {!fresh && !sure && <button className="link" onClick={() => setSure(true)}>Delete this tag</button>}
          {sure && (
            <Main busy={busy} onClick={() => run('Deleting…', async () => { await (await chain()).retire(secret); forget(); go({ name: 'home' }, true); })}>
              Delete it. The sticker will stop working
            </Main>
          )}
        </div>
      </Screen>
      {/* Paper only: twelve of the same sticker, 5 cm wide each. */}
      <div className="sheet" aria-hidden="true">{Array.from({ length: 12 }, (_, i) => <Sticker key={i} link={link} />)}</div>
    </>
  );
}
