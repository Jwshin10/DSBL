import { tuning } from '@/core/tuning';

import type { FriendsState } from './friends';

/** Whether something is waiting for the server, or a friend's place that is open failed to load. */
export function waitingForSignal(
  { waiting, backup, overview }: Pick<FriendsState, 'waiting' | 'backup' | 'overview'>, failedPlaces: number,
) {
  // With backup off, a count of copies is out of date until the server is asked again.
  if (!backup.on && overview?.backup) return true;
  // `restoring` is null while it isn't known how much is left.
  return waiting > 0 || backup.waiting > 0 || backup.removing > 0 || backup.restoring !== 0 || failedPlaces > 0;
}

/**
 * Tries again every so often while something is left over, less often the longer it keeps failing.
 * Stands in for noticing that the signal is back, which would take native code.
 */
export function createRetrier(deps: { pending: () => boolean; attempt: () => Promise<unknown> }) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** Changes on stop, so an attempt that is still going doesn't schedule another. */
  let run = 0;

  function wait(delay: number, mine: number) {
    timer = setTimeout(async () => {
      if (deps.pending()) await deps.attempt().catch(() => undefined);
      if (mine !== run) return;
      wait(deps.pending() ? Math.min(delay * 2, tuning.retryAtMost) : tuning.retryEvery, mine);
    }, delay);
  }
  function stop() {
    run++;
    clearTimeout(timer);
  }
  return {
    start() {
      stop();
      wait(tuning.retryEvery, run);
    },
    stop,
  };
}
