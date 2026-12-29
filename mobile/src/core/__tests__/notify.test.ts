import { offset } from '../geo';
import { arrivalsBlocked, whyNotNotify, type NotifyInput } from '../notify';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const NOW = Date.UTC(2025, 5, 15, 16);
const at = { latitude: 40.7, longitude: -74 };
const input = (extra: Partial<NotifyInput> = {}, place: Partial<NotifyInput['place']> = {}): NotifyInput => ({
  place: { ...at, lastExitAt: NOW - 3 * DAY, lastNotifiedAt: null, ...place },
  lastSavedAt: NOW - 10 * DAY,
  sentAt: [],
  ignoredAreas: [],
  now: NOW,
  timeZone: 'America/New_York',
  ...extra,
});

test('notifies when every rule is met', () => expect(whyNotNotify(input())).toBeNull());

test('never left, or not since the newest memory was saved', () => {
  expect(whyNotNotify(input({}, { lastExitAt: null }))).toBe('never-left');
  expect(whyNotNotify(input({ lastSavedAt: NOW - DAY }))).toBe('never-left');
});

test('away at least 12 hours', () => {
  expect(whyNotNotify(input({}, { lastExitAt: NOW - 12 * HOUR + 1 }))).toBe('not-away-long-enough');
  expect(whyNotNotify(input({}, { lastExitAt: NOW - 12 * HOUR }))).toBeNull();
});

test('once per place in 30 days', () => {
  expect(whyNotNotify(input({}, { lastNotifiedAt: NOW - 30 * DAY + 1 }))).toBe('place-cooldown');
  expect(whyNotNotify(input({}, { lastNotifiedAt: NOW - 30 * DAY }))).toBeNull();
});

test('at most two a day', () => {
  expect(whyNotNotify(input({ sentAt: [NOW - HOUR] }))).toBeNull();
  expect(whyNotNotify(input({ sentAt: [NOW - HOUR, NOW - 2 * HOUR] }))).toBe('daily-limit');
  expect(whyNotNotify(input({ sentAt: [NOW - DAY, NOW - DAY] }))).toBeNull();
});

test('never inside an ignored area', () => {
  const area = { id: 'h', name: 'Home', radius: 150 };
  expect(whyNotNotify(input({ ignoredAreas: [{ ...area, ...offset(at, 149, 0) }] }))).toBe('ignored-area');
  expect(whyNotNotify(input({ ignoredAreas: [{ ...area, ...offset(at, 151, 0) }] }))).toBeNull();
});

describe('daylight saving days in New York', () => {
  const run = (now: number, sent: number) =>
    whyNotNotify(
      input({ now, sentAt: [sent, sent], lastSavedAt: now - 10 * DAY }, { lastExitAt: now - 3 * DAY }),
    );
  test('the 25-hour day is still one day', () => {
    // 2 Nov 2025: 00:30 EDT and 23:30 EST are 24 hours apart on the same date.
    const start = Date.UTC(2025, 10, 2, 4, 30);
    const end = Date.UTC(2025, 10, 3, 4, 30);
    expect(end - start).toBe(DAY);
    expect(run(end, start)).toBe('daily-limit');
    expect(run(end + HOUR, start)).toBeNull();
  });
  test('the 23-hour day ends an hour sooner', () => {
    // 9 Mar 2025: 00:30 EST to 00:30 EDT the next day is 23 hours.
    const start = Date.UTC(2025, 2, 9, 5, 30);
    expect(run(start + 23 * HOUR - 1 - 30 * 60_000, start)).toBe('daily-limit');
    expect(run(start + 23 * HOUR, start)).toBeNull();
  });
});

describe('arrivalsBlocked', () => {
  const fine = { alertsOn: true, notifications: true, always: true, precise: true };

  it('says nothing when alerts work or are switched off', () => {
    expect(arrivalsBlocked(fine)).toBeNull();
    expect(arrivalsBlocked({ ...fine, alertsOn: false, notifications: false })).toBeNull();
  });

  it('names everything that is off', () => {
    expect(arrivalsBlocked({ ...fine, notifications: false })).toEqual(['notifications']);
    expect(arrivalsBlocked({ ...fine, precise: false })).toEqual(['precise']);
    expect(arrivalsBlocked({ ...fine, notifications: false, always: false, precise: false }))
      .toEqual(['notifications', 'always']);
  });
});
