import { inParallel } from '../parallel';

const soon = (ms: number) => new Promise((done) => setTimeout(done, ms));

test('keeps the order and never works on more than the limit', async () => {
  let now = 0;
  let most = 0;
  const results = await inParallel([5, 1, 3, 2, 4], 2, async (n) => {
    most = Math.max(most, ++now);
    await soon(n);
    now--;
    return n * 10;
  });
  expect(results).toEqual([50, 10, 30, 20, 40]);
  expect(most).toBe(2);
});

test('after a failure it starts nothing new and waits for what was started', async () => {
  const done: number[] = [];
  const work = inParallel([1, 2, 3, 4], 2, async (n) => {
    if (n === 1) throw new Error('offline');
    await soon(5);
    done.push(n);
  });
  await expect(work).rejects.toThrow('offline');
  expect(done).toEqual([2]);
});
