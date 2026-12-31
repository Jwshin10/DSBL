import { useLayoutEffect, useState } from 'react';

/**
 * The same functions for as long as the component lives, each doing what the latest one given does.
 * For handing to a memoised child without it being drawn again for every new function.
 */
export function useSteady<T extends Record<string, (...given: never[]) => void>>(actions: T): T {
  const [box] = useState(() => {
    let latest = actions;
    return {
      keep: (next: T) => void (latest = next),
      steady: Object.fromEntries(Object.keys(actions).map((key) => [key, (...given: never[]) => latest[key]!(...given)])) as T,
    };
  });
  useLayoutEffect(() => box.keep(actions));
  return box.steady;
}
