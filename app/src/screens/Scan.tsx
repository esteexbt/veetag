import { useEffect, useRef, useState } from 'preact/hooks';
import { go } from '../state';
import { Bar } from '../ui/Bits';
import { Nav } from '../ui/Nav';
import { Screen } from '../ui/Screen';

/** The secret inside a Veetag link, from this site or any other. */
const secretIn = (text: string) => /\/t#([\w-]{43})$/.exec(text.trim())?.[1];

export function Scan() {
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
        setProblem("Veetag can't use your camera. Allow it in your browser settings, or scan with your phone's own camera app.");
        return;
      }
      if (!on || !video.current) return stream.getTracks().forEach((track) => track.stop());
      video.current.srcObject = stream;
      await video.current.play().catch(() => {});
      const { default: read } = await import('jsqr');
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
      const look = () => {
        const v = video.current;
        if (!on || !v) return;
        if (v.videoWidth) {
          const side = Math.min(v.videoWidth, v.videoHeight);
          canvas.width = canvas.height = Math.min(side, 480);
          ctx.drawImage(v, (v.videoWidth - side) / 2, (v.videoHeight - side) / 2, side, side, 0, 0, canvas.width, canvas.height);
          const code = read(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
          const secret = code && secretIn(code.data);
          if (secret) return go({ name: 'finder', secret });
          if (code?.data) setProblem("That code isn't a Veetag.");
        }
        timer = window.setTimeout(look, 160);
      };
      look();
    })();
    return () => { on = false; clearTimeout(timer); stream?.getTracks().forEach((track) => track.stop()); };
  }, []);
  return (
    <Screen>
      <Bar />
      <h1 style={{ margin: '30px 0 18px' }}>Found something? Scan its tag</h1>
      <section className="glass" data-glass="0.5" style={{ padding: '14px' }}>
        <video ref={video} className="eye" muted playsInline />
        <p style={{ padding: '14px 6px 4px', fontSize: '15px' }} role="status">{problem || 'Point your camera at the code.'}</p>
      </section>
      <div style={{ height: '88px', flex: 'none' }} />
      <Nav here="scan" />
    </Screen>
  );
}
