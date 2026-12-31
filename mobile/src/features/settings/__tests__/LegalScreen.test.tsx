import { readFileSync } from 'fs';
import { join } from 'path';

import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { asMarkdown, privacyPolicy, terms } from '@/legal';
import licences from '@/licences.json';
import { strings } from '@/strings';

import config from '../../../../app.config';
import { dependencies } from '../../../../package.json';
import { LegalScreen } from '../LegalScreen';

const mockWrite = jest.fn();
let mockPage = 'privacy';
let mockOperator: { name: string; country: string; email: string } | null = null;
jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  useLocalSearchParams: () => ({ page: mockPage }),
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/services/native/system', () => ({
  get operator() { return mockOperator; },
  writeTo: (email: string) => mockWrite(email),
}));

const ANA = { name: 'Ana Example', country: 'Portugal', email: 'hello@example.com' };

test('both texts say who runs Linger once that is known', () => {
  for (const text of [privacyPolicy, terms]) {
    expect(JSON.stringify(text(ANA))).toContain('Ana Example, Portugal. You can reach us at hello@example.com');
    expect(JSON.stringify(text(null))).toContain('test version');
    expect(JSON.stringify(text(null))).not.toMatch(/null|undefined/);
  }
});

test('shows the asked page, with a way to write to whoever runs it', async () => {
  mockPage = 'terms';
  mockOperator = ANA;
  await render(<LegalScreen />);
  expect(screen.getByText('What isn’t allowed')).toBeTruthy();
  await act(async () => void fireEvent.press(screen.getByRole('button', { name: strings.legal.contact })));
  expect(mockWrite).toHaveBeenCalledWith('hello@example.com');
});

test('opens a licence', async () => {
  mockPage = 'licences';
  await render(<LegalScreen />);
  expect(screen.queryByText(licences[0]!.text)).toBeNull();
  await act(async () => void fireEvent.press(screen.getAllByRole('button', { name: strings.legal.showLicence })[0]!));
  expect(screen.getByText(licences[0]!.text)).toBeTruthy();
});

test('every package has its licence listed: if not, run `npm run licences`', () => {
  const listed = licences.flatMap((l) => l.names);
  expect(Object.keys(dependencies).filter((name) => !listed.includes(name))).toEqual([]);
});

test('the public pages say the same as the app: if not, run `npm run legal`', () => {
  const page = (name: string) => readFileSync(join(__dirname, '../../../../../docs', name), 'utf8').replace(/\r\n/g, '\n');
  expect(page('privacy.md')).toBe(asMarkdown(privacyPolicy(config.extra!.operator)));
  expect(page('terms.md')).toBe(asMarkdown(terms(config.extra!.operator)));
});
