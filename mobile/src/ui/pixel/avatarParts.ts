import { avatarCode, type Avatar } from '../../core/avatar';
import { discRows } from './shapes';

/**
 * Avatars, drawn by hand on 16 by 16 pixels. A drawing is the row it starts at and its rows.
 * Each character is one pixel: `.` is empty, and the others are colours, see `colorsOf`.
 * The outline is added around the finished figure, so drawings leave it out.
 */
export type Drawing = readonly [from: number, ...rows: string[]];

export const AVATAR_GRID = 16;

const HEAD: Drawing = [4,
  '....ssssssss....',
  '....ssssssss....',
  '....ssssssss....',
  '...ssssssssss...',
  '...SssssssssS...',
  '....ssssssss....',
  '....ssssssss....',
  '.....ssssss.....',
  '......SSSS......',
];

/** `back` is behind the head and shoulders. */
type Hair = { back?: Drawing; front?: Drawing };

const hair: readonly Hair[] = [
  // Short
  { front: [2,
    '....hhhhhhhh....',
    '...hhhhhhhhhh...',
    '...hhhhhhhhhh...',
    '...hhHhhhhHhh...',
    '...h........h...',
  ] },
  // Side parting
  { front: [2,
    '....hhhhhhhh....',
    '...hhhHhhhhhh...',
    '...hhHhhhhhhh...',
    '...hh..hhhhhh...',
    '...h.....hhhh...',
    '............h...',
  ] },
  // Bob
  { back: [4, ...Array<string>(7).fill('..hhhhhhhhhhhh..'), '..HHHH....HHHH..'], front: [2,
    '....hhhhhhhh....',
    '...hhhhhhhhhh...',
    '..hhhhhhhhhhhh..',
    '..hhhhhhhhhhhh..',
    '..hhHHHHHHHHhh..',
    '..hh........hh..',
    '..hh........hh..',
  ] },
  // Long
  { back: [4, ...Array<string>(10).fill('..hhhhhhhhhhhh..'), '..HHHHHHHHHHHH..'], front: [2,
    '....hhhhhhhh....',
    '...hhhhHHhhhh...',
    '..hhhhH..Hhhhh..',
    '..hhhH....Hhhh..',
    '..hhh......hhh..',
    '..hh........hh..',
  ] },
  // Curls
  { back: [4, '..hhhhhhhhhhhh..', '.hhhhhhhhhhhhhh.', '.hhhhhhhhhhhhhh.', '.hhhhhhhhhhhhhh.', '.hhhhhhhhhhhhhh.', '..hhhh....hhhh..'], front: [1,
    '.....hhHhhh.....',
    '...hhhhhhHhhh...',
    '..hhHhhHhhhhhh..',
    '..hhhhhhhhHhhh..',
    '.hhHh.hh.hhhhHh.',
    '.hhh........hhh.',
  ] },
  // Bun
  { front: [1,
    '......hhhh......',
    '......hHHh......',
    '....hhhhhhhh....',
    '...hhhhhhhhhh...',
    '...hhH....Hhh...',
    '...h........h...',
  ] },
  // Spikes
  { front: [1,
    '....h..hh..h....',
    '...hhhhhhhhhh...',
    '..hhhhhhhhhhhh..',
    '...hhhhhhhhhh...',
    '...hhHhHHhHhh...',
    '...h........h...',
  ] },
  // Bunches
  { back: [5, '.hh..........hh.', 'hhhh........hhhh', 'hhhh........hhhh', 'hhhh........hhhh', '.hHh........hHh.', '.HH..........HH.'], front: [2,
    '....hhhHHhhh....',
    '...hhhhHHhhhh...',
    '...hhhhhhhhhh...',
    '...hhhH..Hhhh...',
    '...h........h...',
  ] },
  // Cropped
  { front: [3,
    '....HHHHHHHH....',
    '...HHHHHHHHHH...',
    '...H........H...',
  ] },
  // None
  {},
  // Headscarf
  { back: [4, ...Array<string>(8).fill('..hhhhhhhhhhhh..')], front: [2,
    '....hhhhhhhh....',
    '...hhhhhhhhhh...',
    '..hhhhhhhhhhhh..',
    '..hhhHHHHHHhhh..',
    '..hhH......Hhh..',
    '..hh........hh..',
    '..hh........hh..',
    '..hhh......hhh..',
    '..hhh......hhh..',
    '..hhhh....hhhh..',
    '...hhhhhhhhhh...',
    '...HhhhhhhhHh...',
  ] },
  // Fringe over one eye
  { back: [6, ...Array<string>(4).fill('...hhhhhhhhhh...')], front: [2,
    '....hhhhhhhh....',
    '...hhhhhhhhhh...',
    '..hhhhhhhhHhhh..',
    '..hhhhhhhHhhhh..',
    '..hhhhhhH..hhh..',
    '..hhhhH.....hh..',
    '...hhH......h...',
  ] },
];

const moods: readonly Drawing[] = [
  // Smile
  [7, '......e..e......', '......e..e......', '....b......b....', '......m..m......', '.......mm.......'],
  // Calm
  [7, '......e..e......', '......e..e......', '....b......b....', '.......mm.......'],
  // Laughing
  [7, '......e..e......', '.....e.ee.e.....', '....b......b....', '......mmmm......', '.......mm.......'],
  // Winking
  [7, '......e.........', '......e..ee.....', '....b......b....', '......m..m......', '.......mm.......'],
  // Surprised
  [7, '......e..e......', '......e..e......', '....b......b....', '.......mm.......', '.......mm.......'],
];

const faces: readonly (Drawing | null)[] = [
  null,
  // Glasses
  [6, '.....rr..rr.....', '....rwerrewr....', '....rwerrewr....', '.....rr..rr.....'],
  // Sunglasses
  [7, '....gggggggg....', '.....gggggg.....', '......g..g......'],
  // Freckles
  [9, '....f.f..f.f....'],
  // Moustache
  [9, '......hhhh......', '.....hh..hh.....'],
  // Beard
  [8, '...h........h...', '....h.hhhh.h....', '....hhh..hhh....', '.....hhhhhh.....'],
];

/** `covers` is the first row where hair still shows, so none sticks out of a hat. */
type Hat = { drawing: Drawing; covers: number };

const hats: readonly (Hat | null)[] = [
  null,
  // Cap
  { covers: 4, drawing: [2, '.....aaaaaa.....', '....aaaaaaaa....', '...aaaaaaaaaa...', '...AAAAAAAAAAAA.'] },
  // Woolly hat
  { covers: 4, drawing: [1, '.......ww.......', '.....aaaaaa.....', '....aaaaaaaa....', '...aaaaaaaaaa...', '...wAwAwAwAwA...'] },
  // Headphones
  { covers: 0, drawing: [1, '....aaaaaaaa....', '...a........a...', '..a..........a..', '..a..........a..', '..a..........a..', '.aa..........aa.', '.aA..........Aa.', '.aA..........Aa.'] },
  // Flower
  { covers: 0, drawing: [2, '..........w.w...', '...........a....', '..........w.w...'] },
  // Bow
  { covers: 0, drawing: [1, '....aa.aa.......', '....aaAaa.......', '....aa.aa.......'] },
];

const tops: readonly Drawing[] = [
  // T-shirt
  [13, '....ttSSSStt....', '...tttttttttt...', '..tttttttttttt..'],
  // Shirt with a collar
  [12, '.....w....w.....', '....twwSSwwt....', '...ttttwwtttt...', '..tttttTtttttt..'],
  // Stripes
  [13, '....ttSSSStt....', '...wwwwwwwwww...', '..tttttttttttt..'],
  // Hoodie
  [12, '....TT....TT....', '...tTTTTTTTTt...', '...ttwttttwtt...', '..tttwttttwttt..'],
  // Dungarees
  [13, '....wtwwwwtw....', '...wwttttttww...', '..wwttttttttww..'],
  // Scarf
  [12, '....aaaaaaaa....', '....AaaaaaaA....', '...tttttaattt...', '..ttttttaatttt..'],
];

const HAIR = ['#3F2C2A', '#5F3B2D', '#9C5D3E', '#D9A865', '#F0DDBD', '#A89C95', '#CF8F87', '#8FA284'];
const SKIN = ['#FBE0C8', '#F1C8A3', '#DDA97E', '#BE855C', '#976342', '#7D513B'];
const TOPS = ['#C98B5B', '#CF958A', '#8FA383', '#F3E3C8', '#7B5545', '#8E9CA3'];
const BACKGROUNDS = ['#F0DBBB', '#E9B384', '#E8C1B4', '#BECBAF', '#9A7462', '#BAC1C2'];

export const LINE = '#38211B';
const CREAM = '#FFF8EA';

export const avatarChoices = {
  skin: SKIN, hair, hairColor: HAIR, mood: moods, face: faces, hat: hats, top: tops, topColor: TOPS, background: BACKGROUNDS,
} as const;

/** Lighter above 1, darker below. */
function shade(color: string, by: number): string {
  const parts = [1, 3, 5].map((i) => Math.min(255, Math.round(parseInt(color.slice(i, i + 2), 16) * by)));
  return `#${parts.map((n) => n.toString(16).padStart(2, '0')).join('')}`;
}

export function colorsOf(avatar: Avatar): Record<string, string> {
  const skin = SKIN[avatar.skin]!;
  const hairs = HAIR[avatar.hairColor]!;
  const top = TOPS[avatar.topColor]!;
  // A hat or scarf goes with the clothes without being lost in them.
  const accent = TOPS[(avatar.topColor + 1) % TOPS.length]!;
  return {
    s: skin, S: shade(skin, 0.84),
    h: hairs, H: shade(hairs, 0.76),
    t: top, T: shade(top, 0.8),
    a: accent, A: shade(accent, 0.8),
    e: '#24130F', g: LINE, r: '#A5673F', w: CREAM,
    m: shade(skin, 0.5), b: shade(skin, 0.9), f: shade(skin, 0.7),
  };
}

export type Cells = (string | null)[][];

/** Puts a drawing on `cells`, `left` cells in from their side. */
export function stamp(cells: Cells, drawing: Drawing | null, colors: Record<string, string>, left = 0) {
  if (!drawing) return;
  const [from, ...rows] = drawing;
  // Plain loops: this runs for every pixel of every drawing, while a screen waits for it.
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]!;
    for (let x = 0; x < row.length; x++) {
      const mark = row[x]!;
      if (mark !== '.') cells[from + i]![left + x] = colors[mark]!;
    }
  }
}

/** A line around whatever is drawn. */
export function outline(cells: Cells) {
  const filled = (cell: string | null) => Boolean(cell) && cell !== LINE;
  // Stays inside the grid: reading past the edge of an array is far slower than reading from it.
  for (let y = 0; y < cells.length; y++) {
    const row = cells[y]!;
    for (let x = 0; x < row.length; x++) {
      if (row[x]) continue;
      if (
        (x > 0 && filled(row[x - 1]!)) || (x + 1 < row.length && filled(row[x + 1]!)) ||
        (y > 0 && filled(cells[y - 1]![x]!)) || (y + 1 < cells.length && filled(cells[y + 1]![x]!))
      ) row[x] = LINE;
    }
  }
}

/** A head in the order it is drawn: `back` goes behind the shoulders, `front` over them. */
export function headDrawings(avatar: Avatar): { back: Drawing | null; front: readonly (Drawing | null)[] } {
  const hat = hats[avatar.hat] ?? null;
  /** Without what would stick out of the hat. */
  const under = (drawing: Drawing | undefined): Drawing | null => {
    if (!drawing) return null;
    const [from, ...rows] = drawing;
    const cut = Math.max(0, (hat?.covers ?? 0) - from);
    return [from + cut, ...rows.slice(cut)];
  };
  const { back, front } = hair[avatar.hair]!;
  return {
    back: under(back),
    front: [HEAD, moods[avatar.mood]!, faces[avatar.face] ?? null, under(front), hat?.drawing ?? null],
  };
}

function draw(avatar: Avatar): Cells {
  const cells: Cells = Array.from({ length: AVATAR_GRID }, () => Array<string | null>(AVATAR_GRID).fill(null));
  const colors = colorsOf(avatar);
  const { back, front } = headDrawings(avatar);
  for (const drawing of [back, tops[avatar.top]!, ...front]) stamp(cells, drawing, colors);
  outline(cells);
  return cells;
}

export type AvatarPath = { color: string; path: string };
const drawn = new Map<string, AvatarPath[]>();

/** One path for each colour, inside a round shape `AVATAR_GRID` cells across. */
export function avatarPaths(avatar: Avatar): AvatarPath[] {
  const code = avatarCode(avatar);
  let paths = drawn.get(code);
  if (!paths) {
    const cells = draw(avatar);
    const byColor = new Map<string, string>();
    discRows(AVATAR_GRID).forEach((start, y) => {
      const colorAt = (x: number) => cells[y]![x] ?? BACKGROUNDS[avatar.background]!;
      for (let x = start; x < AVATAR_GRID - start; x++) {
        const from = x;
        const color = colorAt(x);
        while (x + 1 < AVATAR_GRID - start && colorAt(x + 1) === color) x++;
        const width = x + 1 - from;
        byColor.set(color, `${byColor.get(color) ?? ''}M${from} ${y}h${width}v1h${-width}z`);
      }
    });
    paths = [...byColor].map(([color, path]) => ({ color, path }));
    // Shuffling makes a new one each time.
    if (drawn.size >= 300) drawn.clear();
    drawn.set(code, paths);
  }
  return paths;
}
