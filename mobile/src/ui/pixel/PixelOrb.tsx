import { memo } from 'react';
import Svg, { G, Path } from 'react-native-svg';

import { avatarCode, type Avatar } from '@/core/avatar';

import { GLOW } from '../Glow';
import { AVATAR_GRID, avatarPaths } from './avatarParts';
import { discPath } from './shapes';

/** One pixel of an orb, in points. Larger than elsewhere, so it still shows over a busy camera picture. */
const CELL = 4;

/** From the outside in: size in cells, how far up and left of the middle, and colour. */
const BALL = [
  [16, 0, '#A8662B'],
  [14, 0, '#EDAF45'],
  [12, 1, GLOW.body],
  [8, 1, '#FFE796'],
  [4, 2, GLOW.core],
  [2, 2, '#FFFFFF'],
] as const;
const BALL_CELLS = BALL[0][0];
export const ORB = BALL_CELLS * CELL;

/** The same for the light around it, which gets stronger in steps. */
const LIGHT = [[36, 0.14], [30, 0.2], [24, 0.28], [20, 0.36]] as const;
const LIGHT_CELLS = LIGHT[0][0];
export const ORB_LIGHT = LIGHT_CELLS * CELL;

const ball = BALL.map(([size, off, color]) => {
  const at = (BALL_CELLS - size) / 2 - off;
  return { color, path: discPath(size, at, at) };
});
const light = LIGHT.map(([size, opacity]) => {
  const at = (LIGHT_CELLS - size) / 2;
  return { opacity, path: discPath(size, at, at) };
});

// Orbs are drawn once: what is around them changes with every step the user takes.
export const PixelOrb = memo(function PixelOrb() {
  return (
    <Svg width={ORB} height={ORB} viewBox={`0 0 ${BALL_CELLS} ${BALL_CELLS}`}>
      {ball.map(({ color, path }) => <Path key={color} d={path} fill={color} />)}
    </Svg>
  );
});

/** The ring around someone's avatar, from the outside in: size in cells and colour. */
const RING = [[AVATAR_GRID + 4, '#A8662B'], [AVATAR_GRID + 2, '#F4C45C']] as const;
const RING_CELLS = RING[0][0];
export const AVATAR_ORB = RING_CELLS * CELL;
/** One pixel of the avatar on an orb, in points. */
export const AVATAR_CELL = CELL;
const ring = RING.map(([size, color]) => ({ color, path: discPath(size, (RING_CELLS - size) / 2, (RING_CELLS - size) / 2) }));

/** An orb with its owner in it. */
export const AvatarOrb = memo(function AvatarOrb({ avatar }: { avatar: Avatar }) {
  return (
    <Svg width={AVATAR_ORB} height={AVATAR_ORB} viewBox={`0 0 ${RING_CELLS} ${RING_CELLS}`}>
      {ring.map(({ color, path }) => <Path key={color} d={path} fill={color} />)}
      <G x={2} y={2}>
        {avatarPaths(avatar).map(({ color, path }) => <Path key={color} d={path} fill={color} />)}
      </G>
    </Svg>
  );
}, (a, b) => avatarCode(a.avatar) === avatarCode(b.avatar));

export const PixelLight = memo(function PixelLight() {
  return (
    <Svg width={ORB_LIGHT} height={ORB_LIGHT} viewBox={`0 0 ${LIGHT_CELLS} ${LIGHT_CELLS}`}>
      {light.map(({ opacity, path }) => <Path key={opacity} d={path} fill={`rgb(${GLOW.rgb})`} fillOpacity={opacity} />)}
    </Svg>
  );
});
