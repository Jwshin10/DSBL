import { oldestFirst } from '../dates';

test('orders by capture time, oldest first, without changing the list given', () => {
  const items = [{ capturedAt: 30 }, { capturedAt: 10 }, { capturedAt: 20 }];
  expect(oldestFirst(items).map((i) => i.capturedAt)).toEqual([10, 20, 30]);
  expect(items[0]!.capturedAt).toBe(30);
});
