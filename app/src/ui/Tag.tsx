import { codeOf } from '../qr.ts';

/** A square code as one path, so it stays sharp at any print size. */
function Code({ link }: { link: string }) {
  const { size, isDark } = codeOf(link);
  let path = '';
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (isDark(y, x)) path += `M${x} ${y}h1v1h-1z`;
  return (
    <svg className="code" viewBox={`0 0 ${size} ${size}`} role="img" aria-label="QR code" shapeRendering="crispEdges">
      <path d={path} />
    </svg>
  );
}

type Look = { link: string; picture?: string };

/** The sticker, the same on screen and on paper. */
export const Sticker = ({ link, picture }: Look) => (
  <figure className="sticker">
    {picture ? (
      <img className="code worn" src={picture} alt="Your picture, with your tag hidden in it" />
    ) : (
      <Code link={link} />
    )}
    {/* A phone's own camera can't read a picture, so it has to say where to go. */}
    <figcaption>
      Found this? Scan me
      {picture && <small>at {location.host}</small>}
    </figcaption>
  </figure>
);

export const A_SHEET = 12;
/** On paper only: a page of stickers, 5 cm wide each. */
export const Sheet = ({ stickers }: { stickers: Look[] }) => (
  <div className="sheet" aria-hidden="true">
    {stickers.map((sticker, i) => (
      <Sticker key={i} {...sticker} />
    ))}
  </div>
);
