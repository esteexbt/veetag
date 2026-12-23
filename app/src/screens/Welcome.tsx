import { Fingerprint, HandCoins, QrCode } from 'lucide-preact';
import { behind, go, put, setMe, useDo, wallet } from '../state';
import { Main, Privacy, Problem, Terms } from '../ui/Bits';
import { Screen } from '../ui/Screen';
import { Gap } from '../ui/Top';

const points = [
  { Icon: QrCode, text: 'Put a free tag on anything you own' },
  { Icon: HandCoins, text: 'Lose it? Lock a reward for whoever finds it' },
  { Icon: Fingerprint, text: "They're paid when you get it back. Nobody finds it? You take the money back" },
];

/** In at once. The wallet finishes opening behind the page. */
function enter({ address, done }: { address: string; done: Promise<unknown> }, words?: string) {
  setMe(address);
  behind(done, () => setMe(null), words, 'Ready');
}

export function useSignIn() {
  const doing = useDo();
  return {
    ...doing,
    signUp: () => doing.run('Waiting for you…', async () => { enter(await (await wallet()).signUp('My Veetag'), 'Opening…'); put('chats', []); }),
    signIn: () => doing.run('Waiting for you…', async () => enter(await (await wallet()).signIn())),
  };
}

export function Welcome() {
  const { busy, problem, signUp, signIn } = useSignIn();
  return (
    <Screen hero>
      <Gap />
      <h1>Lost things come back when there's a reward.</h1>
      <section className="glass" data-glass="0.64">
        {points.map(({ Icon, text }) => (
          <div className="row" key={text}>
            <span className="round"><Icon size={20} strokeWidth={1.6} /></span>
            <span>{text}</span>
          </div>
        ))}
      </section>
      <div className="stack">
        <Problem>{problem}</Problem>
        <Main busy={busy} onClick={signUp}>Get started</Main>
        <button className="button" data-glass="0.14" disabled={!!busy} onClick={signIn}>I already have an account</button>
        <button className="link" onClick={() => go({ name: 'scan' })}>Found something? Scan its tag</button>
        <p className="soft tiny">No password needed. By starting, you agree to our <Terms /> and <Privacy />.</p>
      </div>
    </Screen>
  );
}
