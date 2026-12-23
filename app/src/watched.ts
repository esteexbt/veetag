// For things that live outside any one page, but that pages show.
import { useEffect, useReducer } from 'preact/hooks';

/** `changed` draws everything that calls `useChanges` again. */
export function watched() {
  const watching = new Set<() => void>();
  return {
    changed: () => {
      for (const look of watching) look();
    },
    useChanges: () => {
      const [, again] = useReducer((count: number) => count + 1, 0);
      useEffect(() => {
        const look = () => again(undefined);
        watching.add(look);
        return () => void watching.delete(look);
      }, []);
    },
  };
}
