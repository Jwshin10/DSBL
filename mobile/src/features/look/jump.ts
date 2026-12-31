/** A friend's jump out of the orb: they crouch on it, hop beside the card and squash on landing. */
const CROUCH_MS = 120;
const HOP_MS = 650;
const SQUASH_MS = 150;

/** When their feet touch down. A card that waits for them unfolds then. */
export const LANDING_MS = CROUCH_MS + HOP_MS;
export const JUMP_MS = LANDING_MS + SQUASH_MS;

/** `ms` into the jump: how much of the hop is done, whether they are crouched, and whether it's over. */
export function jumpAt(ms: number) {
  'worklet';
  const over = ms >= JUMP_MS;
  return {
    hop: Math.min(1, Math.max(0, (ms - CROUCH_MS) / HOP_MS)),
    crouched: ms < CROUCH_MS || (ms >= LANDING_MS && !over),
    over,
  };
}
