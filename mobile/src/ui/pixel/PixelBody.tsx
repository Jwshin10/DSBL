import { memo } from 'react';
import Svg, { Path } from 'react-native-svg';

import { avatarCode, type Avatar } from '@/core/avatar';

import { colorsOf, headDrawings, outline, stamp, type AvatarPath, type Cells, type Drawing } from './avatarParts';
import { bar } from './shapes';

/** One pixel of the figure, in points. The head and the body are drawn on the same pixels. */
export const CELL = 3;
const COLUMNS = 24;
const ROWS = 27;
export const BODY = { width: COLUMNS * CELL, height: ROWS * CELL };
/** Where the 16 wide head sits, and the row through the middle of the face. */
const HEAD_LEFT = 4;
export const FACE_ROW = 8;

/** At rest, the two ends of a wave, and knees bent before and after a jump. */
export const BODY_POSES = ['rest', 'waveOut', 'waveIn', 'crouch'] as const;
export type BodyPose = (typeof BODY_POSES)[number];

/**
 * All but the arm that waves, which is on the right. `t` top, `T` its shade, `s` skin,
 * `p` trousers, `P` their shade, `o` shoes.
 */
const BODY_ROWS: Drawing = [13,
  '.........tttttt.........',
  '.......tttttttttt.......',
  '......ttTttttttT........',
  '......ttTttttttT........',
  '......ttTttttttT........',
  '......ssTttttttT........',
  '......ssTTTTTTTT........',
  '........pppppppp........',
  '........pppPPppp........',
  '........ppp..ppp........',
  '........ppp..ppp........',
  '.......oooo..oooo.......',
];

/** What makes each of the avatar's tops, in the same order. `w` cream, `a` `A` the second colour. */
const CLOTHES: readonly Drawing[] = [
  // T-shirt
  [13, '..........SSSS..........'],
  // Shirt with a collar
  [13, '.........wwSSww.........', '..........wwww..........', '...........Tw...........', '...........T............', '...........Tw...........'],
  // Stripes
  [14, '........wwwwwwww........', '........................', '........wwwwwwww........', '........................', '........wwwwwwww........'],
  // Hoodie
  [13, '.........TTTTTT.........', '..........wTTw..........', '..........w..w..........', '........................', '..........TTTT..........', '.........T....T.........'],
  // Dungarees, over a cream shirt
  [13, '.........wwwwww.........', '.......wwtwwwwtww.......', '......ww.twwwwt.........', '......ww.tttttt.........', '......ww.tttttt.........',
    '........................', '........tttttttt........', '........tttttttt........', '........tttttttt........', '........ttt..ttt........', '........ttt..ttt........'],
  // Scarf
  [13, '........aaaaaaaa........', '........AaaaaaaA........', '............aa..........', '............aa..........', '............AA..........'],
];

/** The rows of the legs that a crouch does without. Everything above comes down by as many. */
const KNEES = { from: 22, rows: 2 };

const ARMS: Record<Exclude<BodyPose, 'crouch'>, Drawing> = {
  rest: [15,
    '................tt......',
    '................tt......',
    '................tt......',
    '................ss......',
    '................ss......',
  ],
  waveOut: [8,
    '.....................ss.',
    '.....................ss.',
    '....................tt..',
    '....................tt..',
    '...................tt...',
    '..................tt....',
    '.................tt.....',
    '................tt......',
  ],
  waveIn: [8,
    '...................ss...',
    '...................ss...',
    '...................tt...',
    '...................tt...',
    '...................tt...',
    '..................tt....',
    '.................tt.....',
    '................tt......',
  ],
};

/** The whole figure in a pose: a colour or nothing for each pixel. */
export function bodyCells(avatar: Avatar, pose: BodyPose): Cells {
  const cells: Cells = Array.from({ length: ROWS }, () => Array<string | null>(COLUMNS).fill(null));
  const colors = colorsOf(avatar);
  const body = { ...colors, p: '#6E5044', P: '#5A4037', o: '#9A7462' };
  const { back, front } = headDrawings(avatar);
  const arm = ARMS[pose === 'crouch' ? 'rest' : pose];
  const raised = pose === 'waveOut' || pose === 'waveIn';
  // Dungarees have the sleeves of the shirt under them.
  const sleeve = avatar.top === 4 ? colors.w! : colors.t!;
  stamp(cells, back, colors, HEAD_LEFT);
  stamp(cells, BODY_ROWS, body);
  stamp(cells, CLOTHES[avatar.top]!, { ...body, S: colors.S! });
  if (!raised) stamp(cells, arm, { ...body, t: sleeve });
  for (const drawing of front) stamp(cells, drawing, colors, HEAD_LEFT);
  // A raised arm is in front of any hair beside it.
  if (raised) stamp(cells, arm, { ...body, t: sleeve });
  // The shoes stay where they are.
  if (pose === 'crouch') {
    cells.splice(KNEES.from, KNEES.rows);
    cells.unshift(...Array.from({ length: KNEES.rows }, () => Array<string | null>(COLUMNS).fill(null)));
  }
  outline(cells);
  return cells;
}

/** The drawing is centred in a square as tall as it is, so this is where it starts in it. */
const LEFT = Math.floor((ROWS - COLUMNS) / 2);

const drawn = new Map<string, AvatarPath[]>();

/** One path for each colour of the figure. Kept, as they appear while something else is moving. */
export function bodyPaths(avatar: Avatar, pose: BodyPose): AvatarPath[] {
  const key = `${avatarCode(avatar)} ${pose}`;
  let paths = drawn.get(key);
  if (!paths) {
    const byColor = new Map<string, string>();
    bodyCells(avatar, pose).forEach((row, y) => {
      for (let x = 0; x < COLUMNS; x++) {
        const color = row[x];
        if (!color) continue;
        const from = x;
        while (x + 1 < COLUMNS && row[x + 1] === color) x++;
        byColor.set(color, (byColor.get(color) ?? '') + bar(LEFT + from, y, x + 1 - from));
      }
    });
    paths = [...byColor].map(([color, path]) => ({ color, path }));
    if (drawn.size >= 90) drawn.clear();
    drawn.set(key, paths);
  }
  return paths;
}

/** Someone's avatar from head to toe, in their clothes. */
export const PixelBody = memo(function PixelBody({ avatar, pose }: { avatar: Avatar; pose: BodyPose }) {
  return (
    <Svg width={BODY.width} height={BODY.height} viewBox={`${LEFT} 0 ${COLUMNS} ${ROWS}`}>
      {bodyPaths(avatar, pose).map(({ color, path }) => <Path key={color} d={path} fill={color} />)}
    </Svg>
  );
}, (a, b) => a.pose === b.pose && avatarCode(a.avatar) === avatarCode(b.avatar));
