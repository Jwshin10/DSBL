import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Icon, PixelDisc, useTheme } from '@/ui';
import { BODY, bodyPaths, CELL as BODY_CELL, type BodyPose } from '@/ui/pixel/PixelBody';
import { ORB_LIGHT, PixelLight, PixelOrb } from '@/ui/pixel/PixelOrb';
import { bar, discPath, discRows } from '@/ui/pixel/shapes';

import { lines } from './scenery';
import { yourAvatar } from './you';

/** One pixel of the picture, in points: as large as those of the orb. */
const CELL = 4;
/** Across the round view, in pixels, without the line around it. */
const VIEW = 60;
const SIZE = (VIEW + 2) * CELL;

const rows = discRows(VIEW);
/** Row `y` of the round view, from `from` on. */
const row = (y: number) => bar(rows[y]!, y, VIEW - 2 * rows[y]!);
const from = (top: number) => rows.map((_, y) => (y < top ? '' : row(y))).join('');
/** Every other pixel of a row, to blend two colours. */
const dots = (y: number) =>
  Array.from({ length: VIEW / 2 }, (_, i) => 2 * i + (y % 2))
    .filter((x) => x >= rows[y]! && x < VIEW - rows[y]!)
    .map((x) => bar(x, y, 1)).join('');
const blend = (y: number) => from(y) + dots(y - 1) + dots(y - 2);
/** Land up to a wavy edge around row `top`, cut off where the view ends. */
const hills = (top: number, height: number, length: number, shift: number) => {
  const edge = rows.map((_, x) => Math.round(top - height * Math.sin(((x + shift) / length) * 2 * Math.PI)));
  return rows.map((start, y) => {
    let path = '';
    for (let x = start; x < VIEW - start; x++) {
      if (y < edge[x]!) continue;
      const first = x;
      while (x + 1 < VIEW - start && y >= edge[x + 1]!) x++;
      path += bar(first, y, x + 1 - first);
    }
    return path;
  }).join('');
};

const evening = [
  { color: '#5B4654', path: from(0) },
  { color: '#80606A', path: blend(17) },
  { color: '#AD8074', path: blend(27) },
  { color: '#D6A684', path: blend(35) },
  { color: '#F0DCC4', path: lines([22, 6, 1], [36, 9, 1], [14, 13, 1], [28, 14, 1], [46, 14, 1], [9, 22, 1], [20, 20, 1], [52, 24, 1]) },
  { color: '#94796F', path: hills(39, 3, 44, 4) },
  { color: '#76806A', path: hills(44, 2, 58, 30) },
  { color: '#5F6B56', path: from(49) },
  { color: '#8A9876', path: lines([12, 50, 3], [38, 51, 3], [47, 50, 2], [19, 55, 3], [34, 56, 4], [26, 52, 2]) },
  { color: '#E3AC9C', path: lines([15, 53, 1], [43, 54, 1], [30, 57, 1]) },
  { color: '#FFF0D0', path: lines([22, 53, 1], [40, 52, 1], [36, 54, 1]) },
];

/** The picture of the first and the last step: someone at a place where a memory waits, or is open. */
export function Cover({ page }: { page: 'welcome' | 'finish' }) {
  const theme = useTheme();
  const welcome = page === 'welcome';
  return (
    <View style={[styles.cover, { backgroundColor: theme.background }]}>
      <View style={{ width: SIZE, height: SIZE }}>
        <View style={StyleSheet.absoluteFill}><Evening line={theme.line} /></View>
        <View style={styles.light}>
          <View style={StyleSheet.absoluteFill}><PixelLight /></View>
          {welcome ? <PixelOrb /> : (
            // An open pin, as on the map.
            <View style={styles.pin}>
              <PixelDisc size={64} fill={theme.glow} line={theme.onGlow} shade={theme.glowShade} />
              <View style={{ marginBottom: 4 }}>
                <Icon name="unlock" size={32} tone="cream" color={theme.onGlow} />
              </View>
              <View style={styles.seal}>
                <PixelDisc size={32} fill={theme.surface} line={theme.line} />
                <Icon name="seal-heart" size={16} />
              </View>
            </View>
          )}
        </View>
        <View style={styles.person}><Person pose={welcome ? 'waveOut' : 'waveIn'} /></View>
        <View style={{ position: 'absolute', left: -36, top: 4 }}><Icon name="sparkles" size={48} /></View>
        <View style={{ position: 'absolute', right: -24, bottom: 24 }}><Icon name="sparkles" size={32} /></View>
      </View>
    </View>
  );
}

const Evening = memo(function Evening({ line }: { line: string }) {
  return (
    <Svg width={SIZE} height={SIZE} viewBox={`-1 -1 ${VIEW + 2} ${VIEW + 2}`}>
      <Path d={discPath(VIEW + 2, -1, -1)} fill={line} />
      {evening.map(({ color, path }) => <Path key={color} d={path} fill={color} />)}
    </Svg>
  );
});

/** A figure is drawn in the middle of a square as tall as it is. */
const FIGURE = BODY.height / BODY_CELL;

/** Like `PixelBody`, with the larger pixels of this picture. */
const Person = memo(function Person({ pose }: { pose: BodyPose }) {
  return (
    <Svg width={FIGURE * CELL} height={FIGURE * CELL} viewBox={`0 0 ${FIGURE} ${FIGURE}`}>
      {bodyPaths(yourAvatar, pose).map(({ color, path }) => <Path key={color} d={path} fill={color} />)}
    </Svg>
  );
});

const styles = StyleSheet.create({
  cover: { flexGrow: 1, minHeight: 300, alignItems: 'center', justifyContent: 'center' },
  light: {
    position: 'absolute', right: 4, top: 44, width: ORB_LIGHT, height: ORB_LIGHT,
    alignItems: 'center', justifyContent: 'center',
  },
  pin: { width: 64, height: 64, alignItems: 'center', justifyContent: 'center' },
  seal: { position: 'absolute', top: -10, right: -12, width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  // The feet are on the grass, on the same pixels as everything else.
  person: { position: 'absolute', left: 9 * CELL, top: 27 * CELL },
});
