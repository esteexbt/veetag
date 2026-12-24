import { Download, ImagePlus, Laptop, Shuffle, Smartphone } from 'lucide-preact';
import type { RefObject } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { toBytes } from '../bytes.ts';
import type { Mine } from '../chain/index.ts';
import { linkFor } from '../link.ts';
import { notify } from '../notice.ts';
import { useWorn, type Worn, wear } from '../picture/pictures.ts';
import { useDo } from '../problems.ts';
import { useTag } from '../things.ts';
import { Back, Main, Problem } from '../ui/Bits.tsx';
import { Button } from '../ui/Button.tsx';
import { beside, thin } from '../ui/icons.ts';
import { Pick } from '../ui/Pick.tsx';
import { Screen } from '../ui/Screen.tsx';
import {
  between,
  type Device,
  drawWallpaper,
  looks,
  type Mix,
  mixFor,
  type Own,
  saveWallpaper,
} from '../ui/wallpaper.ts';
import { NO_PICTURE } from './TagPage.tsx';

const PICK = 'veetag.wallpaper';
type Style = { look: number; seed: number; words: string };
const first: Style = { look: 0, seed: 5.2, words: 'Found this? Scan me' };

/** The look they chose last time. */
function useStyle() {
  const [style, setStyle] = useState<Style>(() => ({ ...first, ...JSON.parse(localStorage.getItem(PICK) ?? '{}') }));
  useEffect(() => localStorage.setItem(PICK, JSON.stringify(style)), [style]);
  return [style, setStyle] as const;
}

/** Their picture, ready to draw. */
function useOwn(worn?: Worn): Own | undefined {
  const [own, setOwn] = useState<Own>();
  useEffect(() => {
    let on = true;
    setOwn(undefined);
    const open = async (src: string) => {
      const image = Object.assign(new Image(), { src });
      await image.decode();
      return image;
    };
    if (worn)
      Promise.all([open(worn.whole), open(worn.square)])
        .then(([whole, square]) => on && setOwn({ whole, square }))
        .catch(console.error);
    return () => {
      on = false;
    };
  }, [worn]);
  return own;
}

/** Draws the wallpaper on screen. A new look flows out of the last one. */
function usePreview(view: RefObject<HTMLCanvasElement | null>, link: string, style: Style, device: Device, own?: Own) {
  const shown = useRef<Mix>(mixFor(style.look, style.seed));
  useEffect(() => {
    const canvas = view.current!;
    const ratio = Math.min(devicePixelRatio || 1, 2);
    const [width, height] = [canvas.clientWidth, canvas.clientHeight].map((side) => Math.round(side * ratio));
    if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
    const draw = () => drawWallpaper(canvas, { mix: shown.current, link, words: style.words.trim(), device, own });

    const from = shown.current;
    const to = mixFor(style.look, style.seed);
    const still = own || from.seed === to.seed || matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (still) {
      if (!own) shown.current = to;
      void document.fonts.ready.then(draw);
      return;
    }
    const began = performance.now();
    let frame = requestAnimationFrame(function step(at) {
      const t = Math.min(1, Math.max(0, (at - began) / 900));
      shown.current = between(from, to, 1 - (1 - t) ** 3);
      draw();
      if (t < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [style, device, own]);
}

export function Wallpaper({ me, secret }: { me: string; secret: string }) {
  const tag = useTag(me, secret);
  const [style, setStyle] = useStyle();
  const [plain, setPlain] = useState(false); // They have a picture, but want a colour here.
  const [chosen, setDevice] = useState<Device>();
  const { busy, problem, run, setProblem } = useDo();
  const worn = useWorn(tag?.id);
  const picture = useOwn(worn);
  const own = plain ? undefined : picture;
  const device = chosen ?? (tag?.kind === 'laptop' ? 'laptop' : 'phone');
  const link = linkFor(secret);
  const view = useRef<HTMLCanvasElement>(null);
  usePreview(view, link, style, device, own);

  const onFile = (file: File) =>
    run(async () => {
      await wear(tag!.id, toBytes(tag!.code!), file);
      setPlain(false);
    }, 'Hiding your tag in it…');
  const save = () =>
    run(async () => {
      const mix = mixFor(style.look, style.seed);
      const how = await saveWallpaper({ mix, link, words: style.words.trim(), device, own });
      if (how === 'saved') notify('Saved. Now set it as your lock screen.', 'good');
    }, 'Making it…');
  return (
    <Screen>
      <Back>
        <h2 className="light">Your lock screen</h2>
      </Back>
      <div className={`phone ${device}`}>
        <canvas
          ref={view}
          role="img"
          aria-label={`${own ? 'Picture' : looks[style.look].name} wallpaper with your tag`}
        />
        <Clock />
      </div>
      <section className="glass picker" data-glass="0.64">
        <div className="looks" role="radiogroup" aria-label="Look">
          <OwnLook
            tag={tag}
            worn={worn}
            chosen={!plain}
            busy={!!busy}
            onChoose={() => setPlain(false)}
            onFile={onFile}
            onProblem={setProblem}
          />
          {looks.map(({ name, colours: [dark, main, light, glow] }, look) => (
            <Button
              key={name}
              role="radio"
              aria-label={name}
              aria-checked={!own && look === style.look}
              onClick={() => {
                setPlain(true);
                setStyle({ ...style, look });
              }}
            >
              <i style={{ background: `linear-gradient(140deg, ${dark}, ${main} 45%, ${light} 75%, ${glow})` }} />
            </Button>
          ))}
        </div>
        <div className="words">
          {own ? (
            <Pick className="round big" label="Change the picture" disabled={!!busy} onFile={onFile}>
              <ImagePlus {...thin} />
            </Pick>
          ) : (
            <Button
              className="round big"
              aria-label="Change the shape"
              onClick={() => setStyle({ ...style, seed: style.seed + 0.9 + Math.random() * 1.6 })}
            >
              <Shuffle {...thin} />
            </Button>
          )}
          {/* A phone's tag goes on the phone, and a laptop's on the laptop. Anything else could go on either. */}
          {tag?.kind === 'other' && (
            <Button
              className="round big"
              aria-label={device === 'phone' ? 'Make it for a laptop' : 'Make it for a phone'}
              onClick={() => setDevice(device === 'phone' ? 'laptop' : 'phone')}
            >
              {device === 'phone' ? <Laptop {...thin} /> : <Smartphone {...thin} />}
            </Button>
          )}
          <input
            value={style.words}
            maxLength={28}
            aria-label="Words under the code"
            placeholder="No words"
            onInput={(event) => setStyle({ ...style, words: event.currentTarget.value })}
          />
        </div>
      </section>
      <div className="stack">
        <Problem>{problem}</Problem>
        <Main busy={busy} onClick={save}>
          <Download {...beside} /> Save it
        </Main>
      </div>
    </Screen>
  );
}

/** Where the phone's own clock will be. */
function Clock() {
  const now = new Date();
  const day = now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  return (
    <p aria-hidden="true">
      <small>{day}</small>
      {now.getHours()}:{String(now.getMinutes()).padStart(2, '0')}
    </p>
  );
}

type OwnProps = {
  tag?: Mine;
  worn?: Worn;
  chosen: boolean;
  busy: boolean;
  onChoose: () => void;
  onFile: (file: File) => void;
  onProblem: (words: string) => void;
};
/** The first look in the row: their own picture, or the way to add one. */
function OwnLook({ tag, worn, chosen, busy, onChoose, onFile, onProblem }: OwnProps) {
  const plus = (
    <i>
      <ImagePlus size={17} strokeWidth={1.8} />
    </i>
  );
  if (worn)
    return (
      <Button className="own" role="radio" aria-label="Your picture" aria-checked={chosen} onClick={onChoose}>
        <i style={{ backgroundImage: `url(${worn.whole})` }} />
      </Button>
    );
  if (tag?.code)
    return (
      <Pick className="own" label="Use a picture" disabled={busy} onFile={onFile}>
        {plus}
      </Pick>
    );
  return (
    <Button className="own" aria-label="Use a picture" onClick={() => onProblem(NO_PICTURE)}>
      {plus}
    </Button>
  );
}
