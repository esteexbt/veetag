import { useTags } from '../state';
import { Back } from '../ui/Bits';
import { Chat } from '../ui/Chat';
import { Screen } from '../ui/Screen';

export function ChatPage({ me, secret }: { me: string; secret: string }) {
  const tag = useTags(me).value?.tags.find((t) => t.secret === secret);
  return (
    <Screen>
      <Back><h2 className="light">{tag?.name}</h2></Back>
      <h1>Agree where to meet</h1>
      <section className="glass" data-glass="0.64">
        <Chat me={me} secret={secret} owner />
      </section>
      <p className="soft small" style={{ margin: '16px 0' }}>Meet somewhere busy. Pay only when you have it in your hands.</p>
    </Screen>
  );
}
