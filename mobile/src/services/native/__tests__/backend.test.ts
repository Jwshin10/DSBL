import type { Backend } from '../../friends';

// The real supabase-js, with a stand-in for the phone's storage and for the server.
const mockStored = new Map<string, string>();
jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: {
    getItem: async (key: string) => mockStored.get(key) ?? null,
    setItem: async (key: string, value: string) => void mockStored.set(key, value),
    removeItem: async (key: string) => void mockStored.delete(key),
  },
}));
jest.mock('expo-file-system', () => ({ Directory: class {}, File: class {}, Paths: {} }));

const realFetch = global.fetch;
const answer = jest.fn<Promise<Response>, [string]>();
let backend: Backend;

const refusal = (status: number, error_code: string) =>
  new Response(JSON.stringify({ error_code, msg: error_code }), { status });

/** A session on this phone whose access token has this long left (seconds). */
function signedIn(left: number) {
  mockStored.set('sb-test-auth-token', JSON.stringify({
    access_token: 'access', refresh_token: 'refresh', token_type: 'bearer', expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + left, user: { id: 'me' },
  }));
}

beforeEach(() => {
  jest.resetModules();
  mockStored.clear();
  answer.mockReset();
  global.fetch = ((url: string) => answer(String(url))) as typeof fetch;
  process.env.EXPO_PUBLIC_SUPABASE_URL = 'https://test.supabase.co';
  process.env.EXPO_PUBLIC_SUPABASE_KEY = 'key';
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  backend = (require('../backend') as typeof import('../backend')).supabaseBackend;
});
afterEach(() => {
  jest.useRealTimers();
  global.fetch = realFetch;
});

test('a phone signed out from another one is signed out, not offline', async () => {
  signedIn(-10);
  answer.mockImplementation(async () => refusal(400, 'refresh_token_not_found'));
  expect(await backend.account()).toBeNull();
  expect(mockStored.size).toBe(0);
});

test('a phone that is offline stays signed in', async () => {
  jest.useFakeTimers();
  signedIn(-10);
  answer.mockRejectedValue(new TypeError('Network request failed'));
  const asked = expect(backend.account()).rejects.toThrow('Network request failed');
  await jest.advanceTimersByTimeAsync(60_000);
  await asked;
  expect(mockStored.size).toBe(1);
});

test('signs out the other phones and stays signed in', async () => {
  signedIn(3600);
  answer.mockImplementation(async () => new Response(null, { status: 204 }));
  await backend.signOutOthers();
  expect(answer.mock.calls).toEqual([['https://test.supabase.co/auth/v1/logout?scope=others']]);
  expect(await backend.account()).toBe('me');
});

test('says so when the server refuses to sign out the others', async () => {
  signedIn(3600);
  answer.mockImplementation(async () => refusal(403, 'session_not_found'));
  await expect(backend.signOutOthers()).rejects.toThrow();
});
