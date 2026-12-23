import { Download, ImagePlus, Laptop, Shuffle, Smartphone } from 'lucide-preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { useWorn, wear } from '../picture/pictures';
import { chain, notify, useDo, useTags } from '../state';
import { Back, Main, Problem } from '../ui/Bits';
import { Pick } from '../ui/Pick';
import { Screen } from '../ui/Screen';
import { between, drawWallpaper, looks, mixFor, saveWallpaper, type Device, type Mix, type Own } from '../ui/wallpaper';
import { linkFor } from './TagPage';

const PICK = 'veetag.wallpaper';
type Style = { look: number; seed: number; words: string };
const first: Style = { look: 0, seed: 5.2, words: 'Found this? Scan me' };

export function Wallpaper({ me, secret }: { me: string; secret: string }) {
  const [pick, setPick] = useState<Style>(() => ({ ...first, ...JSON.parse(localStorage.getItem(PICK) ?? '{}') }));
  const tag = useTags(me).value?.tags.find((t) => t.secret === secret);
  const kind = tag?.kind;
  const picture = useWorn(tag?.id);
  const [plain, setPlain] = useState(false); // They have a picture, but want a colour here.
  const [own, setOwn] = useState<Own>();
  useEffect(() => {
    let on = true;
    setOwn(undefined);
    if (picture) Promise.all([picture.whole, picture.square].map(async (src) => { const image = Object.assign(new Image(), { src }); await image.decode(); return image; }))
      .then(([whole, square]) => on && setOwn({ whole, square })).catch(console.error);
    return () => { on = false; };
  }, [picture]);
  const mine = plain ? undefined : own;
  const [chosen, setDevice] = useState<Device>();
  const device = chosen ?? (kind === 'laptop' ? 'laptop' : 'phone');
  const view = useRef<HTMLCanvasElement>(null);
  const shown = useRef<Mix>(mixFor(pick.look, pick.seed));
  const { busy, problem, run, setProblem } = useDo();
  const link = linkFor(secret);

  // A new look flows out of the last one.
  useEffect(() => {
    localStorage.setItem(PICK, JSON.stringify(pick));
    const canvas = view.current!;
    const ratio = Math.min(devicePixelRatio || 1, 2);
    const [w, h] = [Math.round(canvas.clientWidth * ratio), Math.round(canvas.clientHeight * ratio)];
    if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
    if (mine) return void document.fonts.ready.then(() => drawWallpaper(canvas, shown.current, link, pick.words.trim(), device, mine));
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
  }, [pick, device, mine]);

  const choose = (file: File) => run('Hiding your tag in it…', async () => { await wear(tag!.id, (await chain()).toBytes(tag!.code!), file); setPlain(false); });
  const clock = new Date();
  const save = () => run('Making it…', async () => {
    const how = await saveWallpaper(mixFor(pick.look, pick.seed), link, pick.words.trim(), device, mine);
    if (how === 'saved') notify('Saved. Now set it as your lock screen.', 'good');
  });
  return (
    <Screen>
      <Back><h2 className="light">Your lock screen</h2></Back>
      <div className={`phone ${device}`}>
        <canvas ref={view} role="img" aria-label={`${mine ? 'Picture' : looks[pick.look].name} wallpaper with your tag`} />
        <p aria-hidden="true"><small>{clock.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</small>{clock.getHours()}:{String(clock.getMinutes()).padStart(2, '0')}</p>
      </div>
      <section className="glass picker" data-glass="0.64">
        <div className="looks" role="radiogroup" aria-label="Look">
          {picture ? <button className="own" role="radio" aria-label="Your picture" aria-checked={!plain} onClick={() => setPlain(false)}><i style={{ backgroundImage: `url(${picture.whole})` }} /></button>
            : tag?.code ? <Pick className="own" label="Use a picture" disabled={!!busy} onFile={choose}><i><ImagePlus size={17} strokeWidth={1.8} /></i></Pick>
            : <button className="own" aria-label="Use a picture" onClick={() => setProblem('This tag is from before pictures. Make a new one to use a picture.')}><i><ImagePlus size={17} strokeWidth={1.8} /></i></button>}
          {looks.map(({ name, colours }, look) => (
            <button key={name} role="radio" aria-label={name} aria-checked={!mine && look === pick.look} onClick={() => { setPlain(true); setPick({ ...pick, look }); }}>
              <i style={{ background: `linear-gradient(140deg, ${colours[0]}, ${colours[1]} 45%, ${colours[2]} 75%, ${colours[3]})` }} />
            </button>
          ))}
        </div>
        <div className="words">
          {mine
            ? <Pick className="round big" label="Change the picture" disabled={!!busy} onFile={choose}><ImagePlus size={20} strokeWidth={1.7} /></Pick>
            : <button className="round big" aria-label="Change the shape" onClick={() => setPick({ ...pick, seed: pick.seed + 0.9 + Math.random() * 1.6 })}><Shuffle size={20} strokeWidth={1.7} /></button>}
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
