import { oneAtATime } from '../oneAtATime';

/** Work that waits to be told to finish. */
function held() {
  const waiting: (() => void)[] = [];
  const work = jest.fn(() => new Promise<void>((resolve) => void waiting.push(resolve)));
  const finish = async () => {
    waiting.shift()!();
    await new Promise((resolve) => setImmediate(resolve));
  };
  return { work, finish };
}

test('answers every call made during a run with just one more', async () => {
  const { work, finish } = held();
  const ask = oneAtATime(work);
  ask();
  ask();
  ask();
  ask();
  expect(work).toHaveBeenCalledTimes(1);
  await finish();
  expect(work).toHaveBeenCalledTimes(2);
  await finish();
  expect(work).toHaveBeenCalledTimes(2);
});

test('runs straight away again once it is idle', async () => {
  const { work, finish } = held();
  const ask = oneAtATime(work);
  ask();
  await finish();
  ask();
  expect(work).toHaveBeenCalledTimes(2);
});
