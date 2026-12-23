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
