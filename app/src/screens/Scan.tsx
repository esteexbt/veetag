import { useEffect, useRef, useState } from 'preact/hooks';
import { feel } from '../feel.ts';
import { secretIn } from '../link.ts';
import { go } from '../nav.ts';
import { lookAt } from '../picture/pictures.ts';
import { chain } from '../things.ts';
import { Back } from '../ui/Bits.tsx';
import { Screen } from '../ui/Screen.tsx';
import { Gap } from '../ui/Top.tsx';

const MOST = 640; // Big enough to read from, small enough to read often.
const REST = 60; // Between looks, in thousandths of a second.
const NO_CAMERA =
  "Veetag can't use your camera. Allow it in your browser settings, or scan a square code with your phone's own camera app.";

/** Takes the middle square of what the camera sees. */
function photographer(video: HTMLVideoElement) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  return (): ImageData | undefined => {
    const { videoWidth: width, videoHeight: height } = video;
    if (!width) return undefined; // Still warming up.
    const from = Math.min(width, height);
    const side = Math.min(from, MOST);
    canvas.width = canvas.height = side;
    ctx.drawImage(video, (width - from) / 2, (height - from) / 2, from, from, 0, 0, side, side);
    return ctx.getImageData(0, 0, side, side);
  };
}

/** Reads both kinds of tag: the plain code, and a picture with one hidden in it. */
export function Scan({ me }: { me: string | null }) {
  const view = useRef<HTMLVideoElement>(null);
  const [problem, setProblem] = useState('');
  useEffect(() => {
    const video = view.current!;
    let on = true;
    let timer = 0;
    const photo = photographer(video);
    const look = async () => {
      const frame = photo();
      const { link, code } = frame ? await lookAt(frame) : {};
      const secret = link ? secretIn(link) : code && (await (await chain()).secretFrom(code));
      if (!on) return;
      if (secret) {
        feel('seen');
        return go({ name: 'finder', secret });
      }
      if (link) setProblem("That code isn't a Veetag.");
      timer = window.setTimeout(look, REST);
    };
    const stop = (stream: MediaStream) => {
      for (const track of stream.getTracks()) track.stop();
    };
    const camera = navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } } })
      .then(async (stream) => {
        if (!on) return stop(stream);
        video.srcObject = stream;
        await video.play().catch(() => {}); // It starts by itself on phones that won't be told to.
        look();
        return stream;
      })
      .catch(() => setProblem(NO_CAMERA));
    if (!camera) setProblem(NO_CAMERA);
    return () => {
      on = false;
      clearTimeout(timer);
      camera?.then((stream) => stream && stop(stream));
    };
  }, []);
  return (
    <Screen>
      {me ? <Gap /> : <Back />}
      <h1>Found something? Scan its tag</h1>
      <section className="glass" data-glass="0.64">
        <video ref={view} className="eye" muted playsInline />
        <p className="note under-eye" role="status">
          {problem || 'Point your camera at the code or the picture.'}
        </p>
      </section>
      <div className="room" />
    </Screen>
  );
}
