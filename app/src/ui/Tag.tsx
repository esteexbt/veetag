import qrcode from 'qrcode-generator';

/** A QR code as one path, so it stays sharp at any print size. */
export function Code({ value }: { value: string }) {
  const qr = qrcode(0, 'M');
  qr.addData(value);
  qr.make();
  const n = qr.getModuleCount();
  let path = '';
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) if (qr.isDark(y, x)) path += `M${x} ${y}h1v1h-1z`;
  return (
    <svg className="code" viewBox={`0 0 ${n} ${n}`} role="img" aria-label="QR code" shapeRendering="crispEdges">
      <path d={path} />
    </svg>
  );
}

/** The sticker, the same on screen and on paper. */
export const Sticker = ({ link }: { link: string }) => (
  <figure className="sticker">
    <Code value={link} />
    <figcaption>Found this? Scan me</figcaption>
  </figure>
);

/** A wallpaper with the code on it, for a phone's own lock screen. */
export async function lockScreen(link: string): Promise<void> {
  const [w, h] = [1080, 2340];
  const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
  const ctx = canvas.getContext('2d')!;
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#0e2566');
  sky.addColorStop(1, '#2154db');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  // Low on the screen, clear of the clock and the buttons.
  const card = { x: 290, y: 1230, w: 500, h: 590 };
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.roundRect(card.x, card.y, card.w, card.h, 56);
  ctx.fill();
  const qr = qrcode(0, 'M');
  qr.addData(link);
  qr.make();
  const n = qr.getModuleCount();
  const dot = Math.floor(404 / n);
  const left = Math.round(card.x + (card.w - dot * n) / 2);
  ctx.fillStyle = '#14223d';
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) if (qr.isDark(y, x)) ctx.fillRect(left + x * dot, card.y + 52 + y * dot, dot, dot);
  await document.fonts.load('500 38px "Geist Variable"');
  ctx.font = '500 38px "Geist Variable", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Found this? Scan me', w / 2, card.y + card.h - 44);
  const blob = await new Promise<Blob>((done) => canvas.toBlob((b) => done(b!), 'image/png'));
  const file = new File([blob], 'veetag-lock-screen.png', { type: 'image/png' });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file] });
    return;
  }
  const url = URL.createObjectURL(blob);
  Object.assign(document.createElement('a'), { href: url, download: file.name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
