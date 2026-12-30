import { tuning } from '@/core/tuning';

import { createRetrier, waitingForSignal } from '../retry';

const DONE = { on: false, total: 0, waiting: 0, tooLarge: 0, unsupported: 0, noRoom: 0, restoring: 0, removing: 0 };

test('knows when something is left over', () => {
  expect(waitingForSignal({ waiting: 0, overview: null, backup: DONE }, 0)).toBe(false);
  expect(waitingForSignal({ waiting: 1, overview: null, backup: DONE }, 0)).toBe(true);
  expect(waitingForSignal({ waiting: 0, overview: null, backup: DONE }, 1)).toBe(true);
  const overview = { username: 'me', friends: [], incoming: [], outgoing: [], blocked: [], backup: 2 };
  expect(waitingForSignal({ waiting: 0, overview, backup: DONE }, 0)).toBe(true);
  expect(waitingForSignal({ waiting: 0, overview, backup: { ...DONE, on: true } }, 0)).toBe(false);
  for (const left of [{ waiting: 1 }, { removing: 1 }, { restoring: 2 }, { restoring: null }]) {
    expect(waitingForSignal({ waiting: 0, overview: null, backup: { ...DONE, ...left } }, 0)).toBe(true);
  }
});

describe('retrying', () => {
  beforeEach(() => void jest.useFakeTimers());
  afterEach(() => void jest.useRealTimers());
  const pass = (ms: number) => jest.advanceTimersByTimeAsync(ms);

  function setup() {
    const state = { pending: false, online: false, tries: 0 };
    const retrier = createRetrier({
      pending: () => state.pending,
      attempt: async () => {
        state.tries++;
        if (!state.online) throw new Error('offline');
        state.pending = false;
      },
    });
    retrier.start();
    return { state, retrier };
  }

  test('does nothing while nothing is waiting', async () => {
    const { state } = setup();
    await pass(tuning.retryAtMost * 3);
    expect(state.tries).toBe(0);
  });

  test('waits longer while it keeps failing, then starts over once it works', async () => {
    const { state } = setup();
    state.pending = true;
    await pass(tuning.retryEvery);
    expect(state.tries).toBe(1);
    await pass(tuning.retryEvery);
    expect(state.tries).toBe(1);
    await pass(tuning.retryEvery);
    expect(state.tries).toBe(2);
    await pass(tuning.retryAtMost * 10);
    const tries = state.tries;
    await pass(tuning.retryAtMost);
    expect(state.tries).toBe(tries + 1);

    state.online = true;
    await pass(tuning.retryAtMost);
    expect(state.pending).toBe(false);
    state.pending = true;
    await pass(tuning.retryEvery);
    expect(state.pending).toBe(false);
  });

  test('stops when the app is left', async () => {
    const { state, retrier } = setup();
    state.pending = true;
    retrier.stop();
    await pass(tuning.retryAtMost * 3);
    expect(state.tries).toBe(0);
  });
});
