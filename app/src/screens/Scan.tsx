import { useEffect, useRef, useState } from 'preact/hooks';
import { chain, go } from '../state';
import { lookAt } from '../picture/pictures';
import { Back } from '../ui/Bits';
import { Screen } from '../ui/Screen';
import { Gap } from '../ui/Top';

/** The secret inside a Veetag link, from this site or any other. */
const secretIn = (text: string) => /\/t#([\w-]{43})$/.exec(text.trim())?.[1];

/** Reads both kinds of tag: the plain code, and a picture with one hidden in it. */
export function Scan({ me }: { me: string | null }) {
  const video = useRef<HTMLVideoElement>(null);
  const [problem, setProblem] = useState('');
  useEffect(() => {
    let on = true;
    let stream: MediaStream | undefined;
    let timer = 0;
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } } });
      } catch {
        setProblem("Veetag can't use your camera. Allow it in your browser settings, or scan a square code with your phone's own camera app.");
        return;
      }
      if (!on || !video.current) return stream.getTracks().forEach((track) => track.stop());
      video.current.srcObject = stream;
      await video.current.play().catch(() => {});
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
      const look = async () => {
        const v = video.current;
        if (!on || !v) return;
        if (v.videoWidth) {
          const side = Math.min(v.videoWidth, v.videoHeight);
          canvas.width = canvas.height = Math.min(side, 640);
          ctx.drawImage(v, (v.videoWidth - side) / 2, (v.videoHeight - side) / 2, side, side, 0, 0, canvas.width, canvas.height);
          const { link, code } = await lookAt(ctx.getImageData(0, 0, canvas.width, canvas.height));
          const secret = link ? secretIn(link) : code && await (await chain()).secretFrom(code);
          if (!on) return;
          if (secret) return go({ name: 'finder', secret });
          if (link) setProblem("That code isn't a Veetag.");
        }
        timer = window.setTimeout(look, 60);
      };
      look();
    })();
    return () => { on = false; clearTimeout(timer); stream?.getTracks().forEach((track) => track.stop()); };
  }, []);
  return (
    <Screen>
      {me ? <Gap /> : <Back />}
      <h1>Found something? Scan its tag</h1>
      <section className="glass" data-glass="0.64">
        <video ref={video} className="eye" muted playsInline />
        <p style={{ padding: '16px 0 0', fontSize: '15px' }} role="status">{problem || 'Point your camera at the code or the picture.'}</p>
      </section>
      <div className="room" />
    </Screen>
  );
}
