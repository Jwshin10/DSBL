/**
 * Runs `work` at once, then no more than once every `ms`. However many calls arrive during the
 * wait, one run at the end of it answers them all.
 */
export function atMostEvery(ms: number, work: () => void): () => void {
  let waiting = false;
  let again = false;
  function run() {
    waiting = true;
    // Set first, so that `work` failing can't stop the runs that follow.
    setTimeout(() => {
      waiting = false;
      if (!again) return;
      again = false;
      run();
    }, ms);
    work();
  }
  return () => {
    if (waiting) again = true;
    else run();
  };
}
