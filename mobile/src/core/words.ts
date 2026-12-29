/**
 * Keeps the worst words out of what other people see. Never used on what only the user reads.
 * The list is short on purpose: it holds words that are hardly ever innocent, because a filter
 * that spoils a real name or place is worse than one that misses something. Reporting and
 * blocking are for the rest.
 */
const WORDS = [
  'fuck', 'motherfuck', 'shit', 'bullshit', 'cunt', 'asshole', 'arsehole', 'bitch', 'slut', 'whore',
  'wank', 'bastard', 'porn', 'porno', 'nigger', 'nigga', 'faggot', 'fag', 'retard', 'kike',
  'gook', 'paki', 'tranny', 'rapist', 'pedo', 'paedo',
];
const ENDINGS = ['', 's', 'es', 'ed', 'er', 'ers', 'ing', 'y', 'ty', 'head', 'face'];
const WHOLE = new Set(WORDS.flatMap((word) => ENDINGS.map((ending) => word + ending)));

/** Never part of an innocent word, so they are found inside others too. */
const ANYWHERE = [
  'fuck', 'nigger', 'nigga', 'faggot',
  '씨발', '씨팔', '병신', '개새끼', '지랄', '좆', '썅', 'ㅅㅂ', 'ㅂㅅ',
];

const LOOKALIKES: Record<string, string> = {
  '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', $: 's', '!': 'i',
};

function isRude(piece: string): boolean {
  const lower = piece.toLowerCase();
  // A number alone is a number.
  if (!/[a-z\u0080-\uffff]/.test(lower)) return false;
  const plain = lower.replace(/[013457@$!]/g, (c) => LOOKALIKES[c]!);
  // "shit!" is a word and a mark, but "sh!t" is one word.
  const ways = [plain, lower.replace(/!+$/, '').replace(/[013457@$!]/g, (c) => LOOKALIKES[c]!)];
  return ways.some((way) =>
    [way, way.replace(/(.)\1{2,}/g, '$1')].some(
      (word) => WHOLE.has(word) || ANYWHERE.some((part) => word.includes(part)),
    ),
  );
}

const PIECES = /[^\s.,?;:'"“”‘’()[\]{}<>/\\|*_~#+=&…–—-]+/g;

/** The same text with rude words starred out. */
export function maskRude(text: string): string {
  return text.normalize('NFC').replace(PIECES, (piece) => (isRude(piece) ? '*'.repeat([...piece].length) : piece));
}

export const hasRude = (text: string): boolean => maskRude(text) !== text.normalize('NFC');

/** Usernames have no spaces, so words may be joined by underscores or split up with them. */
export const rudeUsername = (name: string): boolean => hasRude(name) || isRude(name.replaceAll('_', ''));
