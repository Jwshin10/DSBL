import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { ScrollView, Text, View } from 'react-native';

import { scrollFor, Spot, Stage } from '../Stage';

jest.mock('react-native-reanimated', () => {
  const native = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    __esModule: true,
    default: { View: native.View },
    Easing: { out: () => undefined, cubic: undefined },
    useAnimatedStyle: (style: () => object) => style(),
    useReducedMotion: () => true,
    useSharedValue: (value: number) => ({ get: () => value, set: () => undefined }),
    withTiming: (to: number) => to,
  };
});

const hidden = { includeHiddenElements: true };
type Measured = (x: number, y: number, width: number, height: number) => void;

test('puts the lit part in the middle, never past either end of the page', () => {
  expect(scrollFor({ y: 300, height: 100 }, 400, 1000)).toBe(150);
  expect(scrollFor({ y: 10, height: 50 }, 400, 1000)).toBe(0);
  expect(scrollFor({ y: 900, height: 90 }, 400, 1000)).toBe(600);
  // A page that fits doesn't scroll at all.
  expect(scrollFor({ y: 300, height: 90 }, 400, 400)).toBe(0);
});

test('shows the top of a part taller than the space', () => {
  expect(scrollFor({ y: 200, height: 500 }, 400, 1000)).toBe(192);
});

describe('with a page taller than the space', () => {
  const onPressSpot = jest.fn();
  const scrollTo = jest.spyOn(ScrollView.prototype as unknown as { scrollTo: (to: object) => void }, 'scrollTo');
  const measureLayout = jest.spyOn(View.prototype as unknown as { measureLayout: (to: unknown, done: Measured) => void }, 'measureLayout');
  const page = (spot: 'seal' | 'done') => (
    <Stage spot={spot} onPressSpot={onPressSpot}>
      <Spot id="seal"><Text>Seal</Text></Spot>
      <Spot id="done"><Text>Done</Text></Spot>
    </Stage>
  );
  const sized = (id: string, height: number) => act(async () =>
    void fireEvent(screen.getByTestId(id, hidden), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 375, height } } }));

  beforeEach(() => {
    jest.clearAllMocks();
    // Every part is measured as 40 points high, 900 down.
    measureLayout.mockImplementation((_, done) => done(20, 900, 100, 40));
  });

  test('lights up nothing until both sizes are known, then scrolls there', async () => {
    await render(page('seal'));
    await sized('stage', 400);
    expect(screen.queryByTestId('spot-tap', hidden)).toBeNull();
    await sized('stage-page', 1000);
    expect(screen.getByTestId('spot-tap', hidden)).toBeTruthy();
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 600, animated: false });
  });

  test('scrolls again when the space for it changes', async () => {
    await render(page('seal'));
    await sized('stage', 400);
    await sized('stage-page', 1000);
    await sized('stage', 300);
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 700, animated: false });
  });

  test('moves on to another part of the same page', async () => {
    const { rerender } = await render(page('seal'));
    await sized('stage', 400);
    await sized('stage-page', 1000);
    measureLayout.mockImplementation((_, done) => done(20, 100, 100, 40));
    await rerender(page('done'));
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 0, animated: false });
  });

  test('a tap on the lit part goes on', async () => {
    await render(page('seal'));
    await sized('stage', 400);
    await sized('stage-page', 1000);
    await act(async () => void fireEvent.press(screen.getByTestId('spot-tap', hidden)));
    expect(onPressSpot).toHaveBeenCalledTimes(1);
  });
});
