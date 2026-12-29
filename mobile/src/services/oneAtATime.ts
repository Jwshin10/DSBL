/**
 * Runs `work` one at a time. However many calls arrive while it runs, one more run afterwards
 * answers them all, so `work` must read what it needs when it starts and handle its own failures.
 */
export function oneAtATime(work: () => Promise<void>): () => void {
  let running = false;
  let again = false;
  async function run() {
    running = true;
    try {
      do {
        again = false;
        await work();
      } while (again);
    } finally {
      running = false;
    }
  }
  return () => {
    if (running) again = true;
    else void run();
  };
}
