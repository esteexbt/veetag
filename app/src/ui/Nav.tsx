import { MessageCircle, ScanLine, Tag as TagIcon, Wallet } from 'lucide-preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { go, type View } from '../nav.ts';
import { Button } from './Button.tsx';
import { Counted } from './Count.tsx';
import { lensMap } from './liquid.ts';

// Only Chrome and Android browsers can bend live content. Others get clear glass.
const canBend = /Chrome\//.test(navigator.userAgent);

const places = [
  { view: 'home', name: 'Things', Icon: TagIcon },
  { view: 'scan', name: 'Scan', Icon: ScanLine },
  { view: 'chats', name: 'Chat', Icon: MessageCircle },
  { view: 'money', name: 'Money', Icon: Wallet },
] as const;

/** The menu. It stays put while pages move, and its marker slides to where you went. */
type Props = { here: View['name']; hidden: boolean; news: number };
export function Nav({ here, hidden, news }: Props) {
  const bar = useRef<HTMLElement>(null);
  const [map, setMap] = useState<{ url: string; w: number; h: number }>();
  const at = places.findIndex(({ view }) => view === here);
  const last = useRef(0);
  if (at >= 0) last.current = at;
  useLayoutEffect(() => {
    if (!canBend) return;
    const { offsetWidth: w, offsetHeight: h } = bar.current!;
    setMap({ url: lensMap(w, h), w, h });
  }, []);
  return (
    <>
      {map && (
        <svg width="0" height="0" className="lens" aria-hidden="true">
          <filter
            id="lens"
            x="0"
            y="0"
            width={map.w}
            height={map.h}
            filterUnits="userSpaceOnUse"
            colorInterpolationFilters="sRGB"
          >
            <feImage href={map.url} x="0" y="0" width={map.w} height={map.h} result="map" />
            <feGaussianBlur in="SourceGraphic" stdDeviation="1.6" result="soft" />
            <feDisplacementMap in="soft" in2="map" scale="62" xChannelSelector="R" yChannelSelector="G" />
          </filter>
        </svg>
      )}
      <nav ref={bar} className={`nav${map ? ' bend' : ''}${hidden ? ' away' : ''}`} inert={hidden}>
        <span className="marker" style={{ transform: `translateX(${last.current * 100}%)`, opacity: at < 0 ? 0 : 1 }}>
          <i key={last.current} />
        </span>
        {places.map(({ view, name, Icon }) => (
          <Button
            key={view}
            aria-label={view === 'chats' && news ? `${name}, ${news} new` : name}
            aria-current={view === here ? 'page' : undefined}
            onClick={() => go({ name: view })}
          >
            <Counted count={view === 'chats' ? news : 0}>
              <Icon size={24} strokeWidth={view === here ? 2.1 : 1.6} />
            </Counted>
          </Button>
        ))}
      </nav>
    </>
  );
}
