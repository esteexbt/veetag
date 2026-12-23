import { Download, Laptop, Shuffle, Smartphone } from 'lucide-preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { notify, useDo, useTags } from '../state';
import { Back, Main, Problem } from '../ui/Bits';
import { Screen } from '../ui/Screen';
import { between, drawWallpaper, looks, mixFor, saveWallpaper, type Device, type Mix } from '../ui/wallpaper';
import { linkFor } from './TagPage';

const PICK = 'veetag.wallpaper';
type Pick = { look: number; seed: number; words: string };
const first: Pick = { look: 0, seed: 5.2, words: 'Found this? Scan me' };

export function Wallpaper({ me, secret }: { me: string; secret: string }) {
  const [pick, setPick] = useState<Pick>(() => ({ ...first, ...JSON.parse(localStorage.getItem(PICK) ?? '{}') }));
  const kind = useTags(me).value?.tags.find((tag) => tag.secret === secret)?.kind;
  const [chosen, setDevice] = useState<Device>();
  const device = chosen ?? (kind === 'laptop' ? 'laptop' : 'phone');
  const view = useRef<HTMLCanvasElement>(null);
  const shown = useRef<Mix>(mixFor(pick.look, pick.seed));
  const { busy, problem, run } = useDo();
  const link = linkFor(secret);

  // A new look flows out of the last one.
  useEffect(() => {
    localStorage.setItem(PICK, JSON.stringify(pick));
    const canvas = view.current!;
    const ratio = Math.min(devicePixelRatio || 1, 2);
    const [w, h] = [Math.round(canvas.clientWidth * ratio), Math.round(canvas.clientHeight * ratio)];
    if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
    const from = shown.current;
    const to = mixFor(pick.look, pick.seed);
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches || JSON.stringify(from) === JSON.stringify(to);
    const began = performance.now();
    let frame = 0;
    const step = (at: number) => {
      const t = still ? 1 : Math.min(1, (at - began) / 900);
      shown.current = between(from, to, 1 - (1 - t) ** 3);
      drawWallpaper(canvas, shown.current, link, pick.words.trim(), device);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    if (still) document.fonts.ready.then(() => step(began));
    else frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [pick, device]);

  const clock = new Date();
  const save = () => run('Making it…', async () => {
    const how = await saveWallpaper(mixFor(pick.look, pick.seed), link, pick.words.trim(), device);
    if (how === 'saved') notify(`Saved. Now set it as your ${device}'s lock screen in its settings.`, 'good');
  });
  return (
    <Screen>
      <Back><h2 className="light">Your lock screen</h2></Back>
      <div className={`phone ${device}`}>
        <canvas ref={view} role="img" aria-label={`${looks[pick.look].name} wallpaper with your code`} />
        <p aria-hidden="true"><small>{clock.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</small>{clock.getHours()}:{String(clock.getMinutes()).padStart(2, '0')}</p>
      </div>
      <section className="glass picker" data-glass="0.64">
        <div className="looks" role="radiogroup" aria-label="Colour">
          {looks.map(({ name, colours }, look) => (
            <button key={name} role="radio" aria-label={name} aria-checked={look === pick.look} onClick={() => setPick({ ...pick, look })}>
              <i style={{ background: `linear-gradient(140deg, ${colours[0]}, ${colours[1]} 45%, ${colours[2]} 75%, ${colours[3]})` }} />
            </button>
          ))}
        </div>
        <div className="words">
          <button className="round big" aria-label="Change the shape" onClick={() => setPick({ ...pick, seed: pick.seed + 0.9 + Math.random() * 1.6 })}><Shuffle size={20} strokeWidth={1.7} /></button>
          {kind !== 'phone' && kind !== 'laptop' && (
            <button className="round big" aria-label={device === 'phone' ? 'Make it for a laptop' : 'Make it for a phone'} onClick={() => setDevice(device === 'phone' ? 'laptop' : 'phone')}>
              {device === 'phone' ? <Laptop size={20} strokeWidth={1.7} /> : <Smartphone size={20} strokeWidth={1.7} />}
            </button>
          )}
          <input value={pick.words} maxLength={28} aria-label="Words under the code" placeholder="No words" onInput={(e) => setPick({ ...pick, words: e.currentTarget.value })} />
        </div>
      </section>
      <div className="stack">
        <Problem>{problem}</Problem>
        <Main busy={busy} onClick={save}><Download size={19} strokeWidth={1.7} /> Save it</Main>
      </div>
    </Screen>
  );
}
