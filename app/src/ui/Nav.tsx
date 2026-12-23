import { ScanLine, Tag as TagIcon, Wallet } from 'lucide-preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { go, type View } from '../state';
import { lensMap } from './liquid';

const thin = { size: 21, strokeWidth: 1.7 };
// Only Chrome and Android browsers can bend live content. Others get clear glass.
const canBend = /Chrome\//.test(navigator.userAgent);

const places = [
  { view: 'home', name: 'Things', Icon: TagIcon },
  { view: 'scan', name: 'Scan', Icon: ScanLine },
  { view: 'money', name: 'Money', Icon: Wallet },
] as const;

export function Nav({ here }: { here: View['name'] }) {
  const bar = useRef<HTMLElement>(null);
  const [map, setMap] = useState<{ url: string; w: number; h: number }>();
  useLayoutEffect(() => {
    if (!canBend) return;
    const { offsetWidth: w, offsetHeight: h } = bar.current!;
    setMap({ url: lensMap(w, h), w, h });
  }, [here]);
  return (
    <>
      {map && (
        <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
          <filter id="lens" x="0" y="0" width={map.w} height={map.h} filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
            <feImage href={map.url} x="0" y="0" width={map.w} height={map.h} result="map" />
            <feGaussianBlur in="SourceGraphic" stdDeviation="1.6" result="soft" />
            <feDisplacementMap in="soft" in2="map" scale="62" xChannelSelector="R" yChannelSelector="G" />
          </filter>
        </svg>
      )}
      <nav ref={bar} className={map ? 'nav bend' : 'nav'}>
        {places.map(({ view, name, Icon }) =>
          view === here ? (
            <button key={view} aria-current="page"><Icon {...thin} /> {name}</button>
          ) : (
            <button key={view} aria-label={name} onClick={() => go({ name: view })}><Icon {...thin} /></button>
          ),
        )}
      </nav>
    </>
  );
}
