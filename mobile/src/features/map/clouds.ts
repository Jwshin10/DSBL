/** The clouds around the map: what each looks like, where it hangs, and how it moves. */

export const CLOUD = { width: 340, height: 210 };

/** Round puffs that make up a cloud, front to back: centre and radius. */
type Puff = readonly [x: number, y: number, radius: number];
const SHAPES: readonly (readonly Puff[])[] = [
  [[118, 138, 50], [206, 142, 52], [162, 116, 58], [70, 142, 44], [258, 138, 46], [122, 90, 46], [214, 92, 50]],
  [[92, 140, 48], [170, 144, 54], [246, 136, 50], [128, 106, 54], [204, 98, 58], [284, 142, 38], [60, 128, 40]],
  [[140, 142, 54], [224, 140, 50], [100, 112, 52], [182, 102, 60], [264, 118, 46], [62, 144, 42], [146, 78, 40]],
];

export type Cloud = {
  shape: number;
  /** Middle, as a share of the map's width and height. */
  x: number;
  y: number;
  size: number;
  /** Degrees. Clouds at the sides stand upright. */
  turn: number;
};

export const CLOUDS: readonly Cloud[] = [
  { shape: 0, x: 0.07, y: -0.015, size: 1.15, turn: 4 },
  { shape: 1, x: 0.52, y: -0.04, size: 1.1, turn: -5 },
  { shape: 2, x: 0.96, y: -0.005, size: 1.2, turn: 8 },
  { shape: 1, x: -0.035, y: 0.2, size: 0.95, turn: 84 },
  { shape: 0, x: -0.045, y: 0.42, size: 0.95, turn: 96 },
  { shape: 2, x: -0.035, y: 0.64, size: 1, turn: 80 },
  { shape: 0, x: -0.035, y: 0.84, size: 1.05, turn: 60 },
  { shape: 2, x: 1.045, y: 0.23, size: 0.95, turn: -86 },
  { shape: 1, x: 1.045, y: 0.45, size: 1, turn: -97 },
  { shape: 0, x: 1.035, y: 0.66, size: 0.95, turn: -82 },
  { shape: 2, x: 1.035, y: 0.86, size: 1.05, turn: -62 },
  { shape: 1, x: 0.2, y: 1.02, size: 1.2, turn: -6 },
  { shape: 0, x: 0.75, y: 1.03, size: 1.2, turn: 5 },
];

export type Drift = { x: number; y: number; scale: number; turn: number; opacity: number };

/** How much of a drift toward the middle of the map is left, so clouds never push far into it. */
const INWARD = 0.35;

/**
 * Where cloud number `index` has drifted to. Every movement has its own rhythm, and none are
 * multiples of each other, so the sky as a whole doesn't repeat.
 */
export function driftOf(index: number, seconds: number): Drift {
  'worklet';
  const wave = (period: number, start: number) =>
    Math.sin((seconds / (period + ((index * 1.37) % 5)) + start + index * 0.618) * 2 * Math.PI);
  const home = CLOUDS[index]!;
  /** `middle` is which way the middle of the map is: 1, -1, or 0 for a cloud halfway along an edge. */
  const held = (by: number, middle: number) => (by * middle > 0 ? by * INWARD : by);
  const side = home.x < 0.15 ? 1 : home.x > 0.85 ? -1 : 0;
  const end = home.y < 0.1 ? 1 : home.y > 0.95 ? -1 : 0;
  return {
    x: held(34 * wave(17, 0) + 12 * wave(7.3, 0.4), side),
    y: held(26 * wave(21, 0.3) + 9 * wave(8.9, 0.7), end),
    scale: 1 + 0.13 * wave(13, 0.5),
    turn: 9 * wave(26, 0.1),
    opacity: 0.86 + 0.14 * wave(11, 0.8),
  };
}

type Color = string;

/** A cloud, lit from above: each puff has a bright top and a shaded base over the puffs behind. */
export function cloudImage(shape: number, light: Color, shade: Color, alpha: number): string {
  const ball = (x: number, y: number, r: number, color: Color, strength: number) => {
    const at = (share: number) => `rgba(${color},${(alpha * strength * share).toFixed(3)})`;
    return (
      `radial-gradient(circle ${r.toFixed(1)}px at ${x}px ${y}px, ` +
      `${at(1)} 0%, ${at(0.9)} 45%, ${at(0.45)} 74%, ${at(0)} 100%)`
    );
  };
  return SHAPES[shape % SHAPES.length]!
    .flatMap(([x, y, r]) => [ball(x, y - r * 0.2, r * 0.86, light, 0.85), ball(x, y, r * 1.15, shade, 0.6)])
    .join(', ');
}

/** Solid mist at the very edge, thinning out toward the middle. */
export function edgeImage(color: Color, alpha: number): string {
  const at = (share: number) => `rgba(${color},${(alpha * share).toFixed(3)})`;
  const edges = [['bottom', 1], ['top', 1], ['right', 1.2], ['left', 1.2]] as const;
  return edges
    .map(([to, wide]) =>
      `linear-gradient(to ${to}, ${at(1)} 0%, ${at(0.72)} ${4 * wide}%, ${at(0.25)} ${9 * wide}%, ${at(0)} ${14 * wide}%)`)
    .join(', ');
}
