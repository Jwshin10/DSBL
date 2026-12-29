import { memo } from 'react';
import Svg, { Path } from 'react-native-svg';

import { avatarCode, type Avatar } from '@/core/avatar';

import { useTheme } from '../theme';
import { avatarChoices } from './avatarParts';
import { cellsToPath } from './shapes';

/** One pixel of the body, in points. */
const CELL = 2;
const COLUMNS = 24;
const ROWS = 31;
export const BODY = { width: COLUMNS * CELL, height: ROWS * CELL };

/** At rest, and the two ends of a wave. */
export const BODY_POSES = ['rest', 'waveOut', 'waveIn'] as const;
export type BodyPose = (typeof BODY_POSES)[number];

/** A drawing is the row it starts at and its rows, as for avatars. `.` is empty. */
type Drawing = readonly [from: number, ...rows: string[]];

/** All but the arm that waves. The head goes above, over the top rows. `t` shirt, `s` skin, `l` line. */
const BODY_ROWS: Drawing = [17,
  '.........tttttt.........',
  '.......tttttttttt.......',
  '.....ttlttttttttl.......',
  '.....ttlttttttttl.......',
  '.....ttlttttttttl.......',
  '.....ttlttttttttl.......',
  '.....ttlttttttttl.......',
  '.....ss.tttttttt........',
  '........pppppppp........',
  '........pppppppp........',
  '........ppp..ppp........',
  '........ppp..ppp........',
  '.......oooo..oooo.......',
];

const ARMS: Record<BodyPose, Drawing> = {
  rest: [19,
    '.................tt.....',
    '.................tt.....',
    '.................tt.....',
    '.................tt.....',
    '.................tt.....',
    '.................ss.....',
  ],
  waveOut: [11,
    '.....................ss.',
    '.....................ss.',
    '....................tt..',
    '....................tt..',
    '...................tt...',
    '..................tt....',
    '.................tt.....',
    '.................tt.....',
  ],
  waveIn: [11,
    '...................ss...',
    '...................ss...',
    '...................tt...',
    '...................tt...',
    '...................tt...',
    '..................tt....',
    '.................tt.....',
    '.................tt.....',
  ],
};

/** `cellsToPath` centres the drawing in a square, so this is where it starts in it. */
const LEFT = Math.floor((ROWS - COLUMNS) / 2);
const EMPTY = '.'.repeat(COLUMNS);

/** The pose on the whole grid, with a line added around it, marked `l`. */
export function bodyRows(pose: BodyPose): string[] {
  const cells = Array.from({ length: ROWS }, () => [...EMPTY]);
  for (const [from, ...rows] of [BODY_ROWS, ARMS[pose]]) {
    rows.forEach((row, y) => [...row].forEach((mark, x) => {
      if (mark !== '.') cells[from + y]![x] = mark;
    }));
  }
  const filled = (x: number, y: number) => !['.', 'l', undefined].includes(cells[y]?.[x]);
  cells.forEach((row, y) => row.forEach((mark, x) => {
    if (mark === '.' && (filled(x - 1, y) || filled(x + 1, y) || filled(x, y - 1) || filled(x, y + 1))) row[x] = 'l';
  }));
  return cells.map((row) => row.join(''));
}

/** The body under an avatar's head, in their skin and clothes. */
export const PixelBody = memo(function PixelBody({ avatar, pose }: { avatar: Avatar; pose: BodyPose }) {
  const theme = useTheme();
  const shirt = avatarChoices.topColor[avatar.topColor]!;
  const colors = {
    l: theme.line, t: shirt, s: avatarChoices.skin[avatar.skin]!, p: '#6E5044', o: '#38211B',
  };
  const rows = bodyRows(pose);
  return (
    <Svg width={BODY.width} height={BODY.height} viewBox={`${LEFT} 0 ${COLUMNS} ${ROWS}`}>
      {Object.entries(colors).map(([mark, color]) => (
        <Path key={mark} d={cellsToPath(rows, mark, ROWS)} fill={color} />
      ))}
    </Svg>
  );
}, (a, b) => a.pose === b.pose && avatarCode(a.avatar) === avatarCode(b.avatar));
