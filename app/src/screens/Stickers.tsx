import { Printer } from 'lucide-preact';
import { useEffect, useState } from 'preact/hooks';
import { linkFor, newSecret } from '../link.ts';
import { Back } from '../ui/Bits.tsx';
import { Button } from '../ui/Button.tsx';
import { beside } from '../ui/icons.ts';
import { Screen } from '../ui/Screen.tsx';
import { A_SHEET, Sheet, Sticker } from '../ui/Tag.tsx';

const newSheet = () => Array.from({ length: A_SHEET }, () => ({ link: linkFor(newSecret()) }));

/**
 * Stickers for things nobody has tagged yet, to keep in a drawer, give away or sell.
 * Each has a secret of its own and belongs to nobody until it is scanned. Nothing about
 * them is sent or saved, so this page works without an account.
 */
export function Stickers() {
  const [stickers, setStickers] = useState(newSheet);
  useEffect(() => {
    const another = () => setStickers(newSheet()); // Two things can't share a sticker, so no sheet prints twice.
    addEventListener('afterprint', another);
    return () => removeEventListener('afterprint', another);
  }, []);
  return (
    <>
      <Screen>
        <Back />
        <h1>Blank stickers, ready for anything</h1>
        <section className="glass hug" data-glass="0.64">
          <Sticker {...stickers[0]} />
        </section>
        <p className="soft small under">Stick one on, scan it and name it. Then it's yours.</p>
        <div className="stack">
          <Button className="button main" onClick={() => print()}>
            <Printer {...beside} /> Print {A_SHEET} different ones
          </Button>
          <p className="soft tiny">Free. They come out 5 cm wide on A4 paper or sticker sheets.</p>
        </div>
      </Screen>
      <Sheet stickers={stickers} />
    </>
  );
}
