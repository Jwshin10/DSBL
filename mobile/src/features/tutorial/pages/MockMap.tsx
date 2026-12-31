import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { strings } from '@/strings';
import { Icon, PIXEL_FONT, PixelDisc, T, useTheme, type IconName } from '@/ui';
import { discPath } from '@/ui/pixel/shapes';

/** How far away the place in the tutorial is (metres). */
export const SAMPLE_DISTANCE = 240;

/** The map in pixels. It is cut off to fit, so what matters is near the middle. */
const ACROSS = 108;
const DOWN = 140;

const box = (x: number, y: number, width: number, height: number) => `M${x} ${y}h${width}v${height}h${-width}z`;
/** A road that goes `down` rows for every step to the right. */
const slanted = (x: number, y: number, width: number, steps: number, down: number) =>
  Array.from({ length: steps }, (_, i) => box(x + i, y + i * down, width, down)).join('');

/** Where the water starts in each pair of rows. */
const shore = (row: number) => Math.round(84 + 7 * Math.sin(row / 9) + 3 * Math.sin(row / 4) - row / 5);
const water = (inset: number) =>
  Array.from({ length: DOWN / 2 }, (_, i) => box(shore(i) + inset, 2 * i, ACROSS - shore(i) - inset, 2)).join('');

const ROADS: readonly [number, number, number, number][] = [[0, 32, 76, 4], [0, 84, 74, 5], [24, 0, 4, DOWN], [0, 118, 66, 3], [56, 36, 3, 48]];
const roads = (edge: number) =>
  ROADS.map(([x, y, width, height]) => box(x - edge, y - edge, width + 2 * edge, height + 2 * edge)).join('')
  + slanted(28 - edge, 88, 4 + 2 * edge, 26, 2);

const PATHS = {
  sand: water(-2),
  water: water(0),
  deep: water(7),
  waves: [[94, 14], [99, 30], [92, 52], [100, 66], [88, 82], [96, 100], [84, 116], [97, 128]]
    .map(([x, y]) => box(x!, y!, 4, 1) + box(x! + 4, y! + 1, 3, 1)).join(''),
  park: box(33, 43, 18, 36) + box(32, 45, 20, 32) + box(0, 126, 18, 14),
  trees: [[34, 47], [42, 45], [46, 53], [35, 58], [44, 64], [36, 70], [45, 72], [3, 130], [10, 133]]
    .map(([x, y]) => discPath(5, x!, y!)).join(''),
  pond: box(39, 53, 5, 1) + box(38, 54, 7, 3) + box(39, 57, 4, 1),
  houses: [
    [4, 6, 8, 7], [14, 5, 6, 10], [5, 18, 13, 7], [33, 5, 9, 8], [45, 7, 11, 6], [34, 18, 7, 8], [44, 17, 6, 9], [60, 16, 10, 9],
    [3, 42, 8, 9], [13, 41, 7, 6], [4, 56, 14, 7], [5, 69, 6, 9], [14, 68, 6, 8], [62, 42, 8, 7], [63, 54, 6, 10], [62, 70, 7, 8],
    [4, 94, 9, 7], [15, 93, 5, 10], [5, 107, 13, 6], [44, 94, 8, 7], [56, 95, 7, 9], [33, 126, 9, 7], [47, 127, 8, 8],
  ].map(([x, y, width, height]) => box(x!, y!, width!, height!)).join(''),
  edges: roads(1),
  roads: roads(0),
};

const LIGHT = {
  land: '#F1E3CB', houses: '#E6D2B4', park: '#CDD5B4', trees: '#B2C09B', edges: '#DCC6A6', roads: '#FFF8EA',
  sand: '#E9D3A9', water: '#B4CACB', deep: '#A6BFC3', waves: '#CBDADA',
};
const DARK: typeof LIGHT = {
  land: '#3A2B25', houses: '#46352D', park: '#434A37', trees: '#525B43', edges: '#30231E', roads: '#5B473C',
  sand: '#51402F', water: '#384C52', deep: '#314349', waves: '#476069',
};

/** A made-up piece of map in the app's colours, by the water. Fills its parent. */
export const MockMap = memo(function MockMap() {
  const colors = useTheme().dark ? DARK : LIGHT;
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.land }]}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${ACROSS} ${DOWN}`} preserveAspectRatio="xMidYMid slice">
        {(['park', 'trees', 'houses', 'edges', 'roads', 'sand', 'water', 'deep', 'waves'] as const).map((part) => (
          <Path key={part} d={PATHS[part]} fill={colors[part]} />
        ))}
        <Path d={PATHS.pond} fill={colors.water} />
      </Svg>
    </View>
  );
});

/** A pin that looks like the ones on the map. */
export function MockPin({
  open, count = 1, seal, friend, selected,
}: { open?: boolean; count?: number; seal?: IconName; friend?: boolean; selected?: boolean }) {
  const theme = useTheme();
  const size = (selected ? 48 : 40) + (friend && count > 1 ? 8 : 0);
  const color = open ? theme.onGlow : theme.text;
  return (
    <View style={[styles.pin, { width: size, height: size }]}>
      {open && <View style={[styles.halo, { left: size / 2 - 42, top: size / 2 - 42, backgroundColor: theme.glow }]} />}
      <PixelDisc
        size={size}
        fill={open ? theme.glow : theme.surface}
        line={selected ? theme.sea : theme.line}
        shade={open ? theme.glowShade : theme.shade}
      />
      {friend && <Icon name="person" size={16} color={color} />}
      <View style={friend && styles.beside}>
        <Icon name={open ? 'unlock' : 'lock'} size={!friend && count === 1 ? 21 : 16} tone={open ? 'cream' : undefined} color={color} />
      </View>
      {count > 1 && <T allowFontScaling={false} color={color} style={styles.count}>{count}</T>}
      {seal && (
        <View style={styles.seal}>
          <PixelDisc size={BADGE} fill={theme.surface} line={theme.line} />
          <Icon name={seal} size={16} />
        </View>
      )}
    </View>
  );
}

/** What the pin and the sheet say about the place in the tutorial. */
export const SAMPLE_COUNT = 3;
export const sampleSeal = 'seal-star' satisfies IconName;
export const samplePlace = strings.tutorial.sample.place;

const BADGE = 22;

const styles = StyleSheet.create({
  // As in Pin.tsx.
  pin: { alignItems: 'center', justifyContent: 'center', flexDirection: 'row', paddingBottom: 2 },
  halo: { position: 'absolute', width: 84, height: 84, borderRadius: 42, opacity: 0.3 },
  beside: { marginLeft: -3 },
  seal: {
    position: 'absolute', top: -8, right: -9, width: BADGE, height: BADGE,
    alignItems: 'center', justifyContent: 'center',
  },
  count: { fontFamily: PIXEL_FONT, fontSize: 17, lineHeight: 18, marginLeft: 1 },
});
