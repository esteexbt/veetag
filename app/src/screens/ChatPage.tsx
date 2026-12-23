import { useLive } from '../state';
import { Back } from '../ui/Bits';
import { Chat } from '../ui/Chat';
import { Screen } from '../ui/Screen';
import { mine } from './Home';

export function ChatPage({ me, secret }: { me: string; secret: string }) {
  const { value: tag } = useLive(() => mine(me, secret), 60000, [secret]);
  return (
    <Screen>
      <Back><h2 style={{ color: '#fff' }}>{tag?.name}</h2></Back>
      <h1 style={{ margin: '24px 0 20px' }}>Agree where to meet</h1>
      <section className="glass" data-glass="0.5" style={{ padding: '16px' }}>
        <Chat me={me} secret={secret} owner />
      </section>
      <p className="soft small" style={{ margin: '16px 0' }}>Meet somewhere busy. Pay only when you have it in your hands.</p>
    </Screen>
  );
}
