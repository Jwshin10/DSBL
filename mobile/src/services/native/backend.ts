import type { AuthError, SupabaseClient } from '@supabase/supabase-js';
import { Directory, File, Paths } from 'expo-file-system';
import storage from 'expo-sqlite/kv-store';

import type { Person } from '@/core/friends';

import {
  NoRoomError, TooLargeError, TooManySpotsError, UnsupportedError,
  type BackedUpMemory, type Backend, type FriendMemory, type Overview, type RequestResult,
} from '../friends';

/** Neither is a secret: what a person may do is decided by supabase/schema.sql. */
const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_KEY;

const BUCKET = 'memories';
/** The bucket's limit, which is also the most a free project allows. */
const MAX_BYTES = 50 * 1024 * 1024;
/** How long a download may take to start. */
const LINK_SECONDS = 300;

/** Loaded when it is first needed, so the app opens without waiting for it. */
// eslint-disable-next-line @typescript-eslint/no-require-imports
const supabase = () => require('@supabase/supabase-js') as typeof import('@supabase/supabase-js');

let client: SupabaseClient | null = null;
function server(): SupabaseClient {
  if (!url || !key) throw new Error('No server is set up');
  // Sessions are refreshed when they are used, so there is nothing to keep running.
  client ??= supabase().createClient(url, key, {
    auth: { storage, persistSession: true, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return client;
}

async function call<T>(name: string, params?: Record<string, unknown>): Promise<T> {
  const { data, error } = await server().rpc(name, params);
  if (error) throw error;
  return data as T;
}

const said = (error: unknown, words: string) =>
  typeof error === 'object' && error !== null && 'message' in error && String(error.message).includes(words);

/** Whether the server turned down what was typed, rather than being busy or out of reach. */
const turnedDown = (error: AuthError) =>
  supabase().isAuthApiError(error) && error.status >= 400 && error.status < 500 && error.status !== 429;

const downloads = () => new Directory(Paths.cache, 'friends');

const TYPES: Record<string, string> = {
  '.jpg': 'image/jpeg', '.mov': 'video/quicktime', '.mp4': 'video/mp4', '.m4v': 'video/mp4',
};

export const supabaseBackend: Backend = {
  configured: Boolean(url && key),

  async account() {
    let { data, error } = await server().auth.getSession();
    // Signed out from another phone: the first answer is the refusal, and by then the session is gone.
    if (error && !supabase().isAuthRetryableFetchError(error)) ({ data, error } = await server().auth.getSession());
    // Offline with an old session is an error, not signed out.
    if (error) throw error;
    return data.session?.user.id ?? null;
  },
  async sendCode(email) {
    const { error } = await server().auth.signInWithOtp({ email });
    if (!error) return 'sent';
    if (error.status === 429) return 'tooMany';
    if (turnedDown(error)) return 'invalid';
    throw error;
  },
  async verifyCode(email, code) {
    const { data, error } = await server().auth.verifyOtp({ email, token: code, type: 'email' });
    if (!error) return data.user?.id ?? null;
    if (turnedDown(error)) return null;
    throw error;
  },
  async signInWithPassword(email, password) {
    const { data, error } = await server().auth.signInWithPassword({ email, password });
    if (!error) return data.user?.id ?? null;
    if (turnedDown(error)) return null;
    throw error;
  },
  async email() {
    const { data } = await server().auth.getSession();
    return data.session?.user.email ?? null;
  },
  async signOut() {
    // Only this phone, and even when the server can't be reached.
    await server().auth.signOut({ scope: 'local' });
  },
  async signOutOthers() {
    const { auth } = server();
    const { data, error } = await auth.getSession();
    if (error) throw error;
    if (!data.session) throw new Error('Signed out');
    // Not `auth.signOut`: that reports success when the server refuses because this phone was signed out.
    const { error: refused } = await auth.admin.signOut(data.session.access_token, 'others');
    if (refused) throw refused;
  },
  deleteAccount: () => call('delete_account'),

  overview: () => call<Overview>('friends_overview'),
  setUsername: (name) => call('set_username', { name }),
  setAvatar: (code) => call('set_avatar', { code }),
  setAbout: (words) => call('set_about', { words }),
  requestFriend: (username) => call<RequestResult>('request_friend', { name: username }),
  answerFriend: (person, accept) => call('answer_friend', { person, accept }),
  removeFriend: (person) => call('remove_friend', { person }),
  block: (person) => call('block_person', { person }),
  unblock: (person) => call('unblock_person', { person }),
  async nearby(at) {
    try {
      return await call<Person[]>('nearby_people', { lat: at.latitude, lon: at.longitude });
    } catch (error) {
      throw said(error, 'too_many_spots') ? new TooManySpotsError() : error;
    }
  },
  stopNearby: () => call('stop_nearby'),

  async upload(path, uri) {
    const file = new File(uri);
    const contentType = TYPES[file.extension.toLowerCase()];
    if (!contentType) throw new UnsupportedError();
    if (file.size > MAX_BYTES) throw new TooLargeError();
    const { error } = await server().storage.from(BUCKET).upload(path, await file.arrayBuffer(), { contentType });
    if (!error) return;
    // The server has reported these in either field over time.
    const codes = [error.status, 'statusCode' in error ? error.statusCode : null].map(String);
    // Files never change, so one that is there already is the right one.
    if (codes.includes('409')) return;
    if (codes.includes('413')) throw new TooLargeError();
    // In one's own folder, only supabase/limits.sql refuses a file, once the space is used up.
    if (said(error, 'row-level security')) throw new NoRoomError();
    throw error;
  },
  hasRoom: async () => Number(await call('storage_left')) > 0,
  async save(memory, people, backup) {
    await call('save_memory', { memory, people, backup });
  },
  backup: () => call<BackedUpMemory[]>('my_backup'),
  async remove(memoryID) {
    // Files first: afterwards nothing would remember where they are.
    const files = await call<string[]>('my_files', { memory: memoryID ?? null });
    for (let i = 0; i < files.length; i += 100) {
      const { error } = await server().storage.from(BUCKET).remove(files.slice(i, i + 100));
      if (error) throw error;
    }
    await call('remove_memories', { memory: memoryID ?? null });
  },
  async friendPlaces() {
    const rows = await call<{
      owner: string; username: string; place_id: string; name: string | null;
      latitude: number; longitude: number; memories: number;
    }[]>('friend_places');
    return rows.map((r) => ({
      owner: { id: r.owner, username: r.username },
      placeID: r.place_id,
      name: r.name,
      latitude: r.latitude,
      longitude: r.longitude,
      memoryCount: r.memories,
    }));
  },
  openFriendPlace: (person, place, at) =>
    call<FriendMemory[]>('open_friend_place', { person, place, lat: at.latitude, lon: at.longitude }),
  hideFriendPlace: (person, place) => call('hide_friend_place', { person, place }),
  report: (memoryID) => call('report_memory', { memory: memoryID }),

  async download(path) {
    const folder = downloads();
    if (!folder.exists) folder.create({ intermediates: true, idempotent: true });
    const file = new File(folder, path.replaceAll('/', '-'));
    if (file.exists) return file.uri;
    const { data, error } = await server().storage.from(BUCKET).createSignedUrl(path, LINK_SECONDS);
    if (error) throw error;
    // Under another name until it is complete, so half a file is never shown.
    const partial = new File(folder, `${file.name}.part`);
    if (partial.exists) partial.delete();
    await File.downloadFileAsync(data.signedUrl, partial);
    await partial.move(file);
    return file.uri;
  },
  clearDownloads() {
    if (downloads().exists) downloads().delete();
  },
};
