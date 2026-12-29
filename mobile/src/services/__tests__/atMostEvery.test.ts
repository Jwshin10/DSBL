import { atMostEvery } from '../atMostEvery';

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

it('runs the first call at once and answers the ones during the wait with one more', () => {
  const work = jest.fn();
  const call = atMostEvery(1000, work);
  call();
  expect(work).toHaveBeenCalledTimes(1);
  call();
  call();
  jest.advanceTimersByTime(999);
  expect(work).toHaveBeenCalledTimes(1);
  jest.advanceTimersByTime(1);
  expect(work).toHaveBeenCalledTimes(2);
  jest.advanceTimersByTime(5000);
  expect(work).toHaveBeenCalledTimes(2);
});

it('runs at once again after a quiet wait', () => {
  const work = jest.fn();
  const call = atMostEvery(1000, work);
  call();
  jest.advanceTimersByTime(1000);
  call();
  expect(work).toHaveBeenCalledTimes(2);
});

it('keeps waiting between runs while calls go on', () => {
  const work = jest.fn();
  const call = atMostEvery(1000, work);
  for (let at = 0; at < 10_000; at += 100) {
    call();
    jest.advanceTimersByTime(100);
  }
  // One at the start, then one at the end of each wait.
  expect(work).toHaveBeenCalledTimes(11);
});

it('still runs later calls after the work failed', () => {
  const work = jest.fn().mockImplementationOnce(() => {
    throw new Error('no');
  });
  const call = atMostEvery(1000, work);
  expect(call).toThrow('no');
  jest.advanceTimersByTime(1000);
  call();
  expect(work).toHaveBeenCalledTimes(2);
});
