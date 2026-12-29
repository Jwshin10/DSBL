import { useState } from 'react';

import { strings } from '@/strings';

/** Runs one request at a time, with what to show meanwhile and afterwards. */
export function useTask() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  async function run(work: () => Promise<string | null | void>) {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    try {
      setMessage((await work()) ?? null);
    } catch (error) {
      if (__DEV__) console.warn('Request failed', error);
      setMessage(strings.friends.failed);
    } finally {
      setBusy(false);
    }
  }
  /** For moving on to something the last answer isn't about. */
  const clear = () => setMessage(null);
  return { busy, message, run, clear };
}
