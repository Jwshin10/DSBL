import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { avatarOf, type Avatar } from '@/core/avatar';
import { brightness } from '@/core/unlock';
import { strings } from '@/strings';
import { darkTheme, PixelFrame, RoundButton, space, T } from '@/ui';
import { formatToGo } from '@/ui/format';
import { AVATAR_ORB, AvatarOrb, ORB, ORB_LIGHT, PixelLight, PixelOrb } from '@/ui/pixel/PixelOrb';
import { discPath } from '@/ui/pixel/shapes';

import { Spot } from '../Stage';
import type { PageProps } from './index';

const { sample } = strings.tutorial;
const nothing = () => {};
/** How far away the locked one is, in metres. */
const AWAY = 40;
const round = { size: 44, theme: darkTheme, background: darkTheme.raised, onPress: nothing };

export function LookPage({ friends }: PageProps) {
  return (
    <View style={styles.page}>
      <View style={styles.scene}><Evening /></View>
      <View style={[styles.orb, { left: '2%', top: '19%' }]}>
        <Spot id="lockedOrb">
          <Orb owner={strings.look.you} line={strings.look.closer(formatToGo(AWAY))} light={brightness(AWAY)} />
        </Spot>
      </View>
      <View style={[styles.orb, { right: '2%', top: '34%' }]}>
        <Spot id="openOrb">
          {friends ? <Orb owner={sample.friend} avatar={avatarOf({ id: sample.friend })} /> : <Orb owner={strings.look.you} />}
        </Spot>
      </View>
      <View style={styles.top}>
        <RoundButton {...round} icon="close" label={strings.common.close} />
        <Spot id="gallery">
          <RoundButton {...round} icon="gallery" label={strings.look.gallery} />
        </Spot>
      </View>
    </View>
  );
}

/** As in `look/CardFace`, without its slow breathing. */
function Orb({ owner, avatar, line, light = 1 }: { owner: string; avatar?: Avatar; line?: string; light?: number }) {
  return (
    <View style={{ alignItems: 'center' }}>
      <View style={[styles.light, { opacity: light }]}>
        <View style={StyleSheet.absoluteFill}><PixelLight /></View>
        {avatar ? <AvatarOrb avatar={avatar} /> : <PixelOrb />}
      </View>
      <View style={[styles.tag, { marginTop: 8 - (ORB_LIGHT - (avatar ? AVATAR_ORB : ORB)) / 2 }]}>
        <PixelFrame fill={darkTheme.surface} line={darkTheme.line} />
        <T variant="label" center color={darkTheme.text} numberOfLines={1} maxFontSizeMultiplier={1.4}>{owner}</T>
        {line && (
          <T variant="small" center color={darkTheme.text} numberOfLines={2} maxFontSizeMultiplier={1.4}>{line}</T>
        )}
      </View>
    </View>
  );
}

/** As large as the pixels of the orbs. Wide enough for the largest iPhone; its middle always shows. */
const CELL = 4;
const ACROSS = 120;
const DOWN = 90;
const SKY = '#40323F';

const box = (x: number, y: number, width: number, height: number) => `M${x} ${y}h${width}v${height}h${-width}z`;
const band = (y: number, height: number) => box(0, y, ACROSS, height);
/** Two rows of single pixels, to blend the band below them with what is above. */
const blend = (y: number) =>
  [0, 1].map((row) => Array.from({ length: ACROSS / 2 }, (_, i) => box(2 * i + row, y - 1 - row, 1, 1)).join('')).join('');
const hills = (top: number, height: number, length: number, shift: number) =>
  Array.from({ length: ACROSS / 2 }, (_, i) => {
    const y = Math.round(top - height * Math.sin(((2 * i + shift) / length) * 2 * Math.PI));
    return box(2 * i, y, 2, DOWN - y);
  }).join('');
const house = (x: number, y: number, width: number) =>
  box(x + 3, y - 3, width - 6, 1) + box(x + 1, y - 2, width - 2, 1) + box(x - 1, y - 1, width + 2, 1) + box(x, y, width, 80 - y);
const tree = (x: number, y: number, size: number) =>
  discPath(size, x, y) + box(x + Math.floor(size / 2) - 1, y + size - 1, 2, 80 - y - size);

const evening = [
  { color: '#594450', path: band(36, 54) + blend(36) },
  { color: '#7D5B5D', path: band(48, 42) + blend(48) },
  { color: '#A87A66', path: band(58, 32) + blend(58) },
  {
    color: '#CDB5A6',
    path: [[24, 22], [37, 12], [52, 27], [63, 15], [71, 30], [84, 21], [96, 13], [103, 28], [44, 34], [15, 31]]
      .map(([x, y]) => box(x!, y!, 1, 1)).join(''),
  },
  { color: '#775962', path: hills(67, 4, 74, 10) },
  { color: '#5D464D', path: hills(72, 3, 52, 34) },
  { color: '#46343A', path: house(20, 66, 14) + house(36, 69, 11) + house(84, 67, 15) + tree(50, 65, 10) + tree(72, 62, 12) + tree(101, 60, 14) + tree(6, 60, 13) },
  // Lit windows, and a lamp by the path.
  { color: '#E3AC6C', path: box(23, 69, 3, 3) + box(29, 69, 2, 3) + box(39, 72, 2, 2) + box(88, 70, 3, 3) + box(94, 70, 2, 3) + box(64, 66, 3, 3) },
  { color: '#33262A', path: box(65, 69, 1, 12) + box(64, 65, 3, 1) + band(79, 11) },
  { color: '#5A4442', path: box(57, 79, 5, 2) + box(55, 81, 9, 2) + box(52, 83, 14, 3) + box(48, 86, 22, 4) },
  {
    color: '#4A3839',
    path: [[16, 82, 4], [27, 85, 3], [36, 81, 3], [41, 87, 4], [77, 82, 4], [86, 86, 3], [95, 82, 5], [104, 87, 3], [22, 88, 3]]
      .map(([x, y, width]) => box(x!, y!, width!, 1)).join(''),
  },
];

/** What the camera sees: a street in the evening, dim enough for the orbs to stand out. */
const Evening = memo(function Evening() {
  return (
    <Svg width={ACROSS * CELL} height={DOWN * CELL} viewBox={`0 0 ${ACROSS} ${DOWN}`}>
      {evening.map(({ color, path }) => <Path key={color} d={path} fill={color} />)}
    </Svg>
  );
});

const styles = StyleSheet.create({
  page: { flexGrow: 1, minHeight: 340, overflow: 'hidden', backgroundColor: SKY },
  scene: { position: 'absolute', bottom: 0, left: '50%', marginLeft: (-ACROSS * CELL) / 2 },
  top: { position: 'absolute', top: space.s, left: space.m, right: space.m, flexDirection: 'row', justifyContent: 'space-between' },
  // No wider, so the two never cover each other.
  orb: { position: 'absolute', maxWidth: '48%' },
  light: { width: ORB_LIGHT, height: ORB_LIGHT, alignItems: 'center', justifyContent: 'center' },
  tag: { paddingHorizontal: space.s, paddingVertical: space.xs },
});
