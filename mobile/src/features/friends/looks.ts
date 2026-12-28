import { avatarOf, type Avatar } from '@/core/avatar';
import type { FriendsState } from '@/services/friends';

/** What a memory's owner looks like: a friend's ID, or null for the user. Null without an account. */
export function looksOf({ accountID, overview }: Pick<FriendsState, 'accountID' | 'overview'>, friendID: string | null): Avatar | null {
  if (!accountID || !overview?.username) return null;
  if (friendID === null) return avatarOf({ id: accountID, avatar: overview.avatar });
  return avatarOf(overview.friends.find((f) => f.id === friendID) ?? { id: friendID });
}
