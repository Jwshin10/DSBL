import { isPreviewFresh, keptPreviewName } from '../previews';
import { tuning } from '../tuning';

test('a library item is always kept under the same name, safe for a file', () => {
  expect(keptPreviewName('ph://9F98-AB12/L0/001')).toBe('ph-9F98AB12L0001.jpg');
});

test('only a library picture younger than the limit is used again', () => {
  const now = 1_750_000_000_000;
  const name = keptPreviewName('ph://a');
  expect(isPreviewFresh(name, now - tuning.previewKeptFor + 1, now)).toBe(true);
  expect(isPreviewFresh(name, now - tuning.previewKeptFor, now)).toBe(false);
  expect(isPreviewFresh(name, null, now)).toBe(false);
  expect(isPreviewFresh('1234-abcd.jpg', now, now)).toBe(false);
});
