/**
 * A pixel avatar is one choice for each of these, in this order. The numbers are how many choices
 * there are; `ui/pixel/avatarParts.ts` draws them. Both are saved on the server, so only ever add
 * at the end: of this list, and of a part's drawings.
 */
const COUNTS = {
  skin: 6, hair: 12, hairColor: 8, mood: 5, face: 6, hat: 6, top: 6, topColor: 6, background: 6,
} as const;

export type AvatarPart = keyof typeof COUNTS;
export type Avatar = Record<AvatarPart, number>;

export const avatarParts = Object.keys(COUNTS) as AvatarPart[];
export const choicesOf = (part: AvatarPart): number => COUNTS[part];

/** As the server stores it: one letter or digit per part. */
export const avatarCode = (avatar: Avatar): string => avatarParts.map((part) => avatar[part].toString(36)).join('');

/** Null if it isn't one. A choice this version doesn't know yet becomes the first. */
export function readAvatar(code: string | null | undefined): Avatar | null {
  if (!code || !/^[0-9a-z]+$/.test(code)) return null;
  return build((part, i) => {
    const choice = parseInt(code[i] ?? '0', 36);
    return choice < COUNTS[part] ? choice : 0;
  });
}

/** `random` is like `Math.random`. Most people come out without a hat or anything on their face. */
export function randomAvatar(random: () => number): Avatar {
  return build((part) => {
    const plain = (part === 'hat' || part === 'face') && random() < 0.55;
    return plain ? 0 : Math.floor(random() * COUNTS[part]);
  });
}

/** What they chose or, until then, one that is always the same for the same person. */
export const avatarOf = (person: { id: string; avatar?: string | null }): Avatar =>
  readAvatar(person.avatar) ?? randomAvatar(seeded(person.id));

function build(choose: (part: AvatarPart, index: number) => number): Avatar {
  return Object.fromEntries(avatarParts.map((part, i) => [part, choose(part, i)])) as Avatar;
}

/** Numbers that look random but are the same for the same text (FNV-1a, then mulberry32). */
function seeded(text: string): () => number {
  let state = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) state = Math.imul(state ^ text.charCodeAt(i), 0x01000193);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
