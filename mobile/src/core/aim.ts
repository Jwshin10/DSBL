/**
 * Where the camera points, and where a card belongs on screen.
 *
 * `DeviceMotion` on iPhone reports attitude in radians in a frame where X is magnetic north, Y is
 * west and Z is up. Turning that into a matrix first, instead of reading single angles, is what
 * keeps this correct when the phone is held upright: yaw and roll are ambiguous there, but the
 * matrix they produce together is not.
 *
 * Functions marked 'worklet' also run on the UI thread.
 */
export type Rotation = { alpha: number; beta: number; gamma: number };

/** Row-major 3×3 matrix taking device axes (x right, y up, z towards you) to world axes. */
export type Matrix = readonly [
  number, number, number,
  number, number, number,
  number, number, number,
];

export type Vector = readonly [number, number, number];
export type Direction = { heading: number; tilt: number };
export type ScreenPoint = { x: number; y: number; inFront: boolean };

export function normalizeDegrees(degrees: number): number {
  'worklet';
  return ((degrees % 360) + 360) % 360;
}

/** Shortest signed turn from one heading to another, from -180 to 180. */
export function turnBetween(from: number, to: number): number {
  'worklet';
  return ((((to - from) % 360) + 540) % 360) - 180;
}

export function rotationMatrix({ alpha, beta, gamma }: Rotation): Matrix {
  'worklet';
  const ca = Math.cos(alpha);
  const sa = Math.sin(alpha);
  const cb = Math.cos(beta);
  const sb = Math.sin(beta);
  const cg = Math.cos(gamma);
  const sg = Math.sin(gamma);
  // Rz(yaw) · Rx(pitch) · Ry(roll)
  return [
    ca * cg - sa * sb * sg, -sa * cb, ca * sg + sa * sb * cg,
    sa * cg + ca * sb * sg, ca * cb, sa * sg - ca * sb * cg,
    -cb * sg, sb, cb * cg,
  ];
}

/** Direction the back camera faces. Heading is from true north when `declination` is given. */
export function cameraDirection(m: Matrix, declination = 0): Direction {
  'worklet';
  // The camera looks along the device's negative Z axis.
  const north = -m[2];
  const west = -m[5];
  const up = -m[8];
  return {
    heading: normalizeDegrees((Math.atan2(-west, north) * 180) / Math.PI + declination),
    tilt: (Math.asin(Math.max(-1, Math.min(1, up))) * 180) / Math.PI,
  };
}

/** A direction as a unit vector in the magnetic world frame. */
export function directionVector(direction: Direction, declination = 0): Vector {
  'worklet';
  const h = ((direction.heading - declination) * Math.PI) / 180;
  const t = (direction.tilt * Math.PI) / 180;
  return [Math.cos(t) * Math.cos(h), -Math.cos(t) * Math.sin(h), Math.sin(t)];
}

/** Difference between true and magnetic north, or null when the phone can't tell yet. */
export function declinationFrom(trueHeading: number, magHeading: number): number | null {
  if (trueHeading < 0 || magHeading < 0) return null;
  return turnBetween(magHeading, trueHeading);
}

/** Focal length in points for a view this tall, given the camera's vertical field of view. */
export function focalLength(height: number, verticalFieldOfView: number): number {
  'worklet';
  return height / 2 / Math.tan((verticalFieldOfView * Math.PI) / 360);
}

/** Where a world direction lands on screen, with the origin at the top left. */
export function projectToScreen(
  m: Matrix,
  v: Vector,
  focal: number,
  width: number,
  height: number,
): ScreenPoint {
  'worklet';
  // World to device is the transpose.
  const x = m[0] * v[0] + m[3] * v[1] + m[6] * v[2];
  const y = m[1] * v[0] + m[4] * v[1] + m[7] * v[2];
  const depth = -(m[2] * v[0] + m[5] * v[1] + m[8] * v[2]);
  const inFront = depth > 0.05;
  const d = inFront ? depth : 0.05;
  return { x: width / 2 + (focal * x) / d, y: height / 2 - (focal * y) / d, inFront };
}

/**
 * Which way to turn the phone to face `v`: degrees clockwise from the top of the screen, and how
 * far. Based on turning and tilting rather than on screen position, which would send someone over
 * the top for a card behind them.
 */
export function wayTo(m: Matrix, v: Vector): { angle: number; away: number } {
  'worklet';
  const from = cameraDirection(m);
  const turn = turnBetween(from.heading, (Math.atan2(-v[1], v[0]) * 180) / Math.PI);
  const rise = (Math.asin(Math.max(-1, Math.min(1, v[2]))) * 180) / Math.PI - from.tilt;
  // Which way is up on screen, for a phone held at an angle.
  const length = Math.hypot(m[6], m[7]);
  const ux = length > 0.1 ? m[6] / length : 0;
  const uy = length > 0.1 ? m[7] / length : 1;
  return {
    angle: normalizeDegrees((Math.atan2(turn * uy + rise * ux, rise * uy - turn * ux) * 180) / Math.PI),
    away: Math.hypot(turn, rise),
  };
}

/** Whether two matrices are too close for the difference to be seen on screen. */
export function sameAim(a: Matrix, b: Matrix): boolean {
  'worklet';
  for (let i = 0; i < 9; i++) if (Math.abs(a[i]! - b[i]!) > 1e-6) return false;
  return true;
}

/** Moves a matrix part of the way towards another and keeps it a valid rotation. */
export function easeMatrix(from: Matrix, to: Matrix, amount: number): Matrix {
  'worklet';
  const k = Math.max(0, Math.min(1, amount));
  const r = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (let i = 0; i < 9; i++) r[i] = from[i]! + (to[i]! - from[i]!) * k;
  // Gram-Schmidt on the rows.
  const l0 = Math.hypot(r[0]!, r[1]!, r[2]!);
  if (l0 < 1e-3) return to;
  const a = [r[0]! / l0, r[1]! / l0, r[2]! / l0];
  const dot = a[0]! * r[3]! + a[1]! * r[4]! + a[2]! * r[5]!;
  const b = [r[3]! - dot * a[0]!, r[4]! - dot * a[1]!, r[5]! - dot * a[2]!];
  const l1 = Math.hypot(b[0]!, b[1]!, b[2]!);
  if (l1 < 1e-3) return to;
  b[0]! /= l1;
  b[1]! /= l1;
  b[2]! /= l1;
  return [
    a[0]!, a[1]!, a[2]!,
    b[0]!, b[1]!, b[2]!,
    a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!,
  ];
}

const CARD_SPACING = 28;
const ROW_TILT = 24;
const ROWS = [0, ROW_TILT, -ROW_TILT, 2 * ROW_TILT, -2 * ROW_TILT];

/**
 * Gives every card a direction. Cards go back to the spot they had before, then ones with a saved
 * heading go there, moving up or down a row if they would overlap. The rest fill an arc in front
 * of where the user first faced.
 */
export function layoutCards(
  cards: readonly { id: string; heading: number | null; spot?: Direction | null }[],
  facing: number,
  compassReliable: boolean,
): Map<string, Direction> {
  const placed: Direction[] = [];
  const result = new Map<string, Direction>();
  const free = (d: Direction) =>
    placed.every(
      (p) => Math.abs(turnBetween(p.heading, d.heading)) >= CARD_SPACING || p.tilt !== d.tilt,
    );
  const put = (id: string, d: Direction) => {
    placed.push(d);
    result.set(id, d);
  };

  if (compassReliable) {
    for (const { id, spot } of cards) if (spot && free(spot)) put(id, spot);
    for (const card of cards) {
      const saved = card.spot?.heading ?? card.heading;
      if (result.has(card.id) || saved === null) continue;
      const heading = normalizeDegrees(saved);
      const tilt = ROWS.find((t) => free({ heading, tilt: t })) ?? 0;
      put(card.id, { heading, tilt });
    }
  }
  for (const { id } of cards) {
    if (result.has(id)) continue;
    let chosen: Direction = { heading: normalizeDegrees(facing), tilt: 0 };
    // 0, right, left, further right, further left, all the way round.
    for (let step = 0; step * CARD_SPACING <= 360; step++) {
      const side = step % 2 === 1 ? 1 : -1;
      const heading = normalizeDegrees(facing + side * Math.ceil(step / 2) * CARD_SPACING);
      if (free({ heading, tilt: 0 })) {
        chosen = { heading, tilt: 0 };
        break;
      }
    }
    put(id, chosen);
  }
  return result;
}

/**
 * How many degrees of the view a character takes up, and how close to one a card must point to
 * cover it. From their widths on screen (92 and 156 points) on a phone 844 points tall.
 */
const CHARACTER_SPAN = 8;
const COVER_WITHIN = 11;

/** Where someone stands: by `direction`, `place` character widths to the side of it. */
export type Standing = { direction: Direction; place: number };

/**
 * A spot for each of `ids`, which are cards in `layout`: under their own card, or under a lower
 * one that would cover them. Those who would stand on each other line up side by side, in the
 * order of their cards and centred between them.
 */
export function standingSpots(layout: ReadonlyMap<string, Direction>, ids: readonly string[]): Map<string, Standing> {
  const cards = [...layout.values()];
  const line = (members: readonly string[]) => {
    const from = layout.get(members[0]!)!.heading;
    const sorted = members
      .map((id) => ({ id, turn: turnBetween(from, layout.get(id)!.heading) }))
      .sort((a, b) => a.turn - b.turn);
    const heading = normalizeDegrees(from + (sorted[0]!.turn + sorted[sorted.length - 1]!.turn) / 2);
    const places = sorted.map(({ id }, i) => ({ id, place: i - (sorted.length - 1) / 2 }));
    const covering = cards.filter((card) =>
      places.some((p) => Math.abs(turnBetween(heading + p.place * CHARACTER_SPAN, card.heading)) < COVER_WITHIN),
    );
    const tilt = Math.min(...members.map((id) => layout.get(id)!.tilt), ...covering.map((c) => c.tilt));
    return { members, places, direction: { heading, tilt } };
  };

  const groups = ids.map((id) => line([id]));
  // A longer line, or one that moved down a row, can reach the next: join until none overlap.
  for (let i = 0; i < groups.length; i++) {
    const a = groups[i]!;
    const j = groups.findIndex((b, k) =>
      k > i && b.direction.tilt === a.direction.tilt &&
      Math.abs(turnBetween(a.direction.heading, b.direction.heading)) <
        ((a.members.length + b.members.length) / 2) * CHARACTER_SPAN,
    );
    if (j < 0) continue;
    groups[i] = line([...a.members, ...groups[j]!.members]);
    groups.splice(j, 1);
    i = -1;
  }
  return new Map(groups.flatMap(({ places, direction }) => places.map(({ id, place }) => [id, { direction, place }])));
}
