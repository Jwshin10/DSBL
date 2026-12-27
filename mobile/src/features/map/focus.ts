import { createSignal } from '@/services/signal';

/** Which place the map should show next, for example after tapping an arrival notification. */
const changed = createSignal<string>();
let waiting: string | null = null;

export const mapFocus = {
  show(placeID: string) {
    waiting = placeID;
    changed.emit(placeID);
  },
  take(): string | null {
    const id = waiting;
    waiting = null;
    return id;
  },
  subscribe: changed.subscribe,
};
