import { fireEvent, render, screen } from '@testing-library/react-native';

import { strings } from '@/strings';

import { NoteCaption } from '../NoteCaption';

const measure = (lines: number) =>
  fireEvent(screen.getByTestId('note-measure', { includeHiddenElements: true }), 'textLayout', {
    nativeEvent: { lines: Array.from({ length: lines }, () => ({})) },
  });

test('a note of two lines has nothing more to read', async () => {
  await render(<NoteCaption note="short" active />);
  await measure(2);
  expect(screen.queryByText(strings.look.readMore)).toBeNull();
});

test('a long note opens on request, and is short again after its page is left', async () => {
  const view = await render(<NoteCaption note="long" active />);
  await measure(9);
  await fireEvent.press(screen.getByText(strings.look.readMore));
  await fireEvent.press(screen.getByText(strings.look.showLess));
  await fireEvent.press(screen.getByText(strings.look.readMore));
  await view.rerender(<NoteCaption note="long" active={false} />);
  expect(screen.queryByText(strings.look.showLess)).toBeNull();
});
