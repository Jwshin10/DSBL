import { memo } from 'react';
import { PixelRatio } from 'react-native';
import Svg, { G, Path } from 'react-native-svg';

import { avatarCode, type Avatar as Looks } from '@/core/avatar';

import { useTheme } from '../theme';
import { AVATAR_GRID, avatarPaths } from './avatarParts';
import { discPath } from './shapes';

/** With a line around it, one pixel wide. */
const GRID = AVATAR_GRID + 2;
const EDGE = discPath(GRID, 0, 0);

/** What someone looks like, in a round frame. Decoration only: their name is always next to it. */
export const Avatar = memo(function Avatar({ avatar, size = 45 }: { avatar: Looks; size?: number }) {
  const theme = useTheme();
  // Every drawn pixel covers a whole number of screen pixels, or edges would blur.
  const ratio = PixelRatio.get();
  const drawn = (Math.max(1, Math.round((size * ratio) / GRID)) * GRID) / ratio;
  return (
    <Svg
      width={drawn}
      height={drawn}
      viewBox={`0 0 ${GRID} ${GRID}`}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Path d={EDGE} fill={theme.line} />
      <G x={1} y={1}>
        {avatarPaths(avatar).map(({ color, path }) => <Path key={color} d={path} fill={color} />)}
      </G>
    </Svg>
  );
}, (a, b) => a.size === b.size && avatarCode(a.avatar) === avatarCode(b.avatar));
