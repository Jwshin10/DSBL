import { render } from '@testing-library/react-native';

import type { Draft } from '../drafts';
import { SaveFlow } from '../SaveFlow';

const mockPreview = jest.fn((_: { uri: string | null }) => null);
const mockFriends = { overview: null };
jest.mock('../Preview', () => ({ Preview: (props: { uri: string | null }) => mockPreview(props) }));
jest.mock('../Sealed', () => ({ Sealed: () => null }));
jest.mock('../WhereStep', () => ({ WhereStep: ({ children }: { children: React.ReactNode }) => children }));
jest.mock('@/features/hooks', () => ({ useFriends: () => mockFriends }));
jest.mock('@/services/app', () => ({ clock: { now: () => 1_750_000_000_000 } }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const draft = (_: unknown, i: number): Draft => ({
  key: `${i}`, kind: 'photo', assetID: `ph://${i}`, fileUri: null, capturedAt: 1_740_000_000_000, at: null,
  accuracy: null, locationSource: 'photoMetadata', heading: null, note: null, durationMs: null,
  pixelWidth: 1, pixelHeight: 1, isCapture: false,
});

test('asking where hundreds of photos were makes only the pictures near the screen', async () => {
  await render(<SaveFlow drafts={Array.from({ length: 300 }, draft)} onFinish={jest.fn()} onCancel={jest.fn()} />);
  const made = new Set(mockPreview.mock.calls.map(([{ uri }]) => uri));
  expect(made).toContain('ph://0');
  expect(made.size).toBeLessThan(20);
});
