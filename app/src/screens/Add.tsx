import { useState } from 'preact/hooks';
import { behind, chain, edit, go, type List, peek, put, useDo } from '../state';
import { hangHere } from '../ring/bell';
import { Back, Main, Problem } from '../ui/Bits';
import { kinds } from '../ui/kinds';
import { Screen } from '../ui/Screen';

export function Add({ me }: { me: string }) {
  const [kind, setKind] = useState('');
  const [name, setName] = useState('');
  const { busy, problem, run } = useDo();
  const chosen = kinds.find((k) => k.kind === kind);
  const make = () =>
    run('Waiting for you…', async () => {
      const { tag, sent, done } = await (await chain()).makeTag(me, { name: name.trim() || (kind === 'other' ? 'Thing' : chosen!.name), kind });
      const list = peek<List>('tags') ?? { tags: [], locked: 0 };
      put('tags', { ...list, tags: [tag, ...list.tags] });
      go({ name: 'tag', secret: tag.secret, fresh: true }, true);
      behind(done, () => edit(tag.secret, null), 'Saving…', 'Saved', sent);
      done.then(() => hangHere(tag)).catch(console.error);
    });
  return (
    <Screen>
      <Back />
      <h1>What are you tagging?</h1>
      <section className="glass" data-glass="0.64">
        <div className="kinds" role="radiogroup" aria-label="Kind of item">
          {kinds.map(({ kind: k, name: label, Icon }) => (
            <button key={k} role="radio" aria-checked={k === kind} onClick={() => setKind(k)}>
              <span className="round"><Icon size={20} strokeWidth={1.6} /></span>
              {label}
            </button>
          ))}
        </div>
        <label className="field">
          <span>Name it</span>
          <input value={name} maxLength={40} placeholder={kind === 'other' ? 'What is it?' : chosen ? `My ${chosen.name.toLowerCase().replace('id', 'ID')}` : 'Black backpack'} onInput={(e) => setName(e.currentTarget.value)} />
        </label>
        <p className="hint">Only you can see this name.</p>
      </section>
      <div className="stack">
        <Problem>{problem}</Problem>
        <Main busy={busy} disabled={!kind} onClick={make}>Make my tag</Main>
      </div>
    </Screen>
  );
}
