import { Fingerprint, HandCoins, QrCode } from 'lucide-preact';
import { setMe, useDo, wallet } from '../state';
import { Bar, Main, Problem } from '../ui/Bits';
import { Screen } from '../ui/Screen';

const points = [
  { Icon: QrCode, text: 'Put a free tag on anything you own' },
  { Icon: HandCoins, text: 'Lose it? Lock a reward for whoever finds it' },
  { Icon: Fingerprint, text: "They're paid when you get it back. Nobody finds it? You take the money back" },
];

export function useSignIn() {
  const doing = useDo();
  return {
    ...doing,
    signUp: () => doing.run('Setting you up…', async () => setMe(await (await wallet()).signUp('My Veetag'))),
    signIn: () => doing.run('Signing you in…', async () => setMe(await (await wallet()).signIn())),
  };
}

export function Welcome() {
  const { busy, problem, signUp, signIn } = useSignIn();
  return (
    <Screen>
      <Bar />
      <h1 style={{ margin: '34px 0 26px' }}>Lost things come back when there's a reward.</h1>
      <section className="glass" data-glass="0.5" style={{ padding: '14px 18px' }}>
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
        <button className="button" data-glass="0.35" disabled={!!busy} onClick={signIn}>I already have an account</button>
        <p className="soft small">No password. You use your fingerprint, face or screen lock.</p>
      </div>
    </Screen>
  );
}
