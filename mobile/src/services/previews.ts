import { withTimeout } from './ports';

export type PreviewKind = 'photo' | 'video';
/** Makes a small picture of a library item or file, and returns its address. */
export type MakePreview = (uri: string, kind: PreviewKind) => Promise<string>;

type Job = { uri: string; kind: PreviewKind; listeners: Set<(preview: string | null) => void> };

/**
 * Small pictures for lists of photos and videos, made a few at a time. Ones that scrolled away
 * before their turn are dropped.
 */
export function createPreviews(make: MakePreview, { limit = 3, timeout = 20_000, discard = (_uri: string) => {} } = {}) {
  const ready = new Map<string, string>();
  const jobs = new Map<string, Job>();
  const queue: Job[] = [];
  let running = 0;
  /** Grows with every `clear`. */
  let cleared = 0;

  function next() {
    while (running < limit) {
      const job = queue.shift();
      if (!job) return;
      if (job.listeners.size === 0) {
        jobs.delete(job.uri);
        continue;
      }
      running++;
      void run(job).finally(() => {
        running--;
        next();
      });
    }
  }

  async function run(job: Job) {
    const before = cleared;
    let preview: string | null = null;
    try {
      // One stuck on a slow download mustn't hold up the rest.
      preview = await withTimeout(make(job.uri, job.kind), timeout, null);
    } catch (error) {
      if (__DEV__) console.warn('No preview', error);
    }
    jobs.delete(job.uri);
    // Failures aren't kept, so showing it again tries again.
    if (preview && before === cleared) ready.set(job.uri, preview);
    for (const listener of job.listeners) listener(preview);
  }

  return {
    /** Forgets every picture, for when their files are removed. */
    clear() {
      cleared++;
      ready.clear();
    },
    /** Forgets one that would not show, so the next request makes it again. */
    forget(uri: string) {
      ready.delete(uri);
      discard(uri);
    },
    /** The picture, if it was made before. */
    ready: (uri: string) => ready.get(uri) ?? null,
    /** Asks for the picture, or null if there can't be one. Returns a way to stop waiting. */
    request(uri: string, kind: PreviewKind, listener: (preview: string | null) => void): () => void {
      let job = jobs.get(uri);
      if (!job) {
        job = { uri, kind, listeners: new Set() };
        jobs.set(uri, job);
        queue.push(job);
      }
      const { listeners } = job;
      listeners.add(listener);
      next();
      return () => void listeners.delete(listener);
    },
  };
}
