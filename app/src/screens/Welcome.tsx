import { HandCoins, MessageCircle, QrCode } from 'lucide-preact';
import { go } from '../nav.ts';
import { Main, PrivacyLink, Problem, TermsLink } from '../ui/Bits.tsx';
import { Button } from '../ui/Button.tsx';
import { thin } from '../ui/icons.ts';
import { Screen } from '../ui/Screen.tsx';
import { Gap } from '../ui/Top.tsx';
import { useSignIn } from './SignIn.tsx';

const points = [
  { Icon: QrCode, text: 'Put a free tag on your bag, keys or phone' },
  { Icon: MessageCircle, text: 'Whoever finds it scans the tag and chats with you to return it' },
  { Icon: HandCoins, text: 'You can add a reward if you want. They get it once you have your item' },
];

export function Welcome() {
  const { busy, problem, signUp, signIn } = useSignIn();
  return (
    <Screen hero>
      <Gap />
      <h1>Get your lost things back.</h1>
      <section className="glass" data-glass="0.64">
        {points.map(({ Icon, text }) => (
          <div className="row" key={text}>
            <span className="round">
              <Icon {...thin} />
            </span>
            <span>{text}</span>
          </div>
        ))}
      </section>
      <div className="stack">
        <Problem>{problem}</Problem>
        <Main busy={busy} onClick={signUp}>
          Get started
        </Main>
        <Button className="button" data-glass="0.14" disabled={!!busy} onClick={signIn}>
          I already have an account
        </Button>
        <div className="links">
          <Button className="link" onClick={() => go({ name: 'scan' })}>
            Scan a tag
          </Button>
          <Button className="link" onClick={() => go({ name: 'try' })}>
            Try being the finder
          </Button>
        </div>
        <p className="soft tiny">
          No password needed. By starting, you agree to our <TermsLink /> and <PrivacyLink />.
        </p>
      </div>
    </Screen>
  );
}
