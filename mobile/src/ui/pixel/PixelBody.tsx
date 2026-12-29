import { memo } from 'react';
import Svg, { Path } from 'react-native-svg';

import { avatarCode, type Avatar } from '@/core/avatar';

import { colorsOf, headDrawings, outline, stamp, type Cells, type Drawing } from './avatarParts';
import { cellsToPath } from './shapes';

/** One pixel of the figure, in points. The head and the body are drawn on the same pixels. */
export const CELL = 3;
const COLUMNS = 24;
const ROWS = 27;
export const BODY = { width: COLUMNS * CELL, height: ROWS * CELL };
/** Where the 16 wide head sits, and the row through the middle of the face. */
const HEAD_LEFT = 4;
export const FACE_ROW = 8;

/** At rest, and the two ends of a wave. */
export const BODY_POSES = ['rest', 'waveOut', 'waveIn'] as const;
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

const ARMS: Record<BodyPose, Drawing> = {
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
  const arm = ARMS[pose];
  // Dungarees have the sleeves of the shirt under them.
  const sleeve = avatar.top === 4 ? colors.w! : colors.t!;
  stamp(cells, back, colors, HEAD_LEFT);
  stamp(cells, BODY_ROWS, body);
  stamp(cells, CLOTHES[avatar.top]!, { ...body, S: colors.S! });
  if (pose === 'rest') stamp(cells, arm, { ...body, t: sleeve });
  for (const drawing of front) stamp(cells, drawing, colors, HEAD_LEFT);
  // A raised arm is in front of any hair beside it.
  if (pose !== 'rest') stamp(cells, arm, { ...body, t: sleeve });
  outline(cells);
  return cells;
}

/** `cellsToPath` centres the drawing in a square, so this is where it starts in it. */
const LEFT = Math.floor((ROWS - COLUMNS) / 2);

/** Someone's avatar from head to toe, in their clothes. */
export const PixelBody = memo(function PixelBody({ avatar, pose }: { avatar: Avatar; pose: BodyPose }) {
  const cells = bodyCells(avatar, pose);
  const colors = [...new Set(cells.flat())].filter((color) => color !== null);
  return (
    <Svg width={BODY.width} height={BODY.height} viewBox={`${LEFT} 0 ${COLUMNS} ${ROWS}`}>
      {colors.map((color) => {
        const rows = cells.map((row) => row.map((cell) => (cell === color ? '#' : '.')).join(''));
        return <Path key={color} d={cellsToPath(rows, '#', ROWS)} fill={color} />;
      })}
    </Svg>
  );
}, (a, b) => a.pose === b.pose && avatarCode(a.avatar) === avatarCode(b.avatar));
