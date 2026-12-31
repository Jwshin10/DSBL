import { createPreviews } from '../previews';

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

/** Previews that finish when told to. */
function setup(options?: { limit?: number; timeout?: number }) {
  const started: string[] = [];
  const finish = new Map<string, (preview: string | Error) => void>();
  const previews = createPreviews((uri) => {
    started.push(uri);
    return new Promise((resolve, reject) =>
      finish.set(uri, (p) => (typeof p === 'string' ? resolve(p) : reject(p))));
  }, options);
  return { previews, started, finish };
}

beforeEach(() => jest.spyOn(console, 'warn').mockImplementation(() => undefined));

test('makes a few at a time, each once, and remembers them', async () => {
  const { previews, started, finish } = setup({ limit: 2 });
  const got: (string | null)[] = [];
  for (const uri of ['a', 'b', 'c', 'a']) previews.request(uri, 'photo', (p) => got.push(p));
  expect(started).toEqual(['a', 'b']);
  finish.get('a')!('small-a');
  await settle();
  expect(got).toEqual(['small-a', 'small-a']);
  expect(previews.ready('a')).toBe('small-a');
  expect(started).toEqual(['a', 'b', 'c']);
});

test('skips ones nobody is waiting for any more', async () => {
  const { previews, started, finish } = setup({ limit: 1 });
  previews.request('a', 'photo', () => undefined);
  const stop = previews.request('b', 'photo', () => undefined);
  previews.request('c', 'photo', () => undefined);
  stop();
  finish.get('a')!('small-a');
  await settle();
  expect(started).toEqual(['a', 'c']);
  previews.request('b', 'photo', () => undefined);
  finish.get('c')!('small-c');
  await settle();
  expect(started).toEqual(['a', 'c', 'b']);
});

test('one that fails or gets stuck lets the rest through, and can be tried again', async () => {
  jest.useFakeTimers();
  const { previews, started, finish } = setup({ limit: 1, timeout: 20 });
  const got: [string, string | null][] = [];
  for (const uri of ['broken', 'stuck', 'fine']) previews.request(uri, 'photo', (p) => got.push([uri, p]));
  finish.get('broken')!(new Error('no'));
  await jest.advanceTimersByTimeAsync(20);
  finish.get('fine')!('small');
  await jest.advanceTimersByTimeAsync(0);
  jest.useRealTimers();
  expect(got).toEqual([['broken', null], ['stuck', null], ['fine', 'small']]);
  previews.request('broken', 'photo', () => undefined);
  expect(started.at(-1)).toBe('broken');
});

test('after clearing, pictures are made again, including ones that were being made', async () => {
  const { previews, started, finish } = setup();
  previews.request('a', 'photo', () => undefined);
  finish.get('a')!('small-a');
  await settle();
  previews.request('b', 'photo', () => undefined);
  previews.clear();
  finish.get('b')!('small-b');
  await settle();
  expect([previews.ready('a'), previews.ready('b')]).toEqual([null, null]);
  previews.request('a', 'photo', () => undefined);
  finish.get('a')!('new-a');
  await settle();
  expect(started).toEqual(['a', 'b', 'a']);
  expect(previews.ready('a')).toBe('new-a');
});

test('one that would not show is discarded and made again', async () => {
  const discard = jest.fn();
  const make = jest.fn(async () => 'small');
  const previews = createPreviews(make, { discard });
  previews.request('a', 'photo', () => undefined);
  await settle();
  previews.forget('a');
  expect(discard).toHaveBeenCalledWith('a');
  expect(previews.ready('a')).toBeNull();
  previews.request('a', 'photo', () => undefined);
  expect(make).toHaveBeenCalledTimes(2);
});
