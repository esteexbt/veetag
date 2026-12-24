import { render } from 'preact';
import { App } from './App.tsx';
import { feelPresses } from './feel.ts';
import { keepNewest } from './newest.ts';
import './styles/index.css';

const REST = 700;

/** The scroll bar shows while something scrolls, then goes away. */
const resting = new WeakMap<HTMLElement, number>();
addEventListener(
  'scroll',
  ({ target }) => {
    const box = target === document ? document.documentElement : (target as HTMLElement);
    box.dataset.moving = '';
    clearTimeout(resting.get(box));
    resting.set(
      box,
      window.setTimeout(() => delete box.dataset.moving, REST),
    );
  },
  { capture: true, passive: true },
);

feelPresses();
keepNewest();
render(<App />, document.getElementById('root')!);
