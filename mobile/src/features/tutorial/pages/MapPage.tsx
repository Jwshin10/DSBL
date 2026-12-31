import { Image, StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { strings } from '@/strings';
import { Button, Card, RoundButton, space, T, useTheme } from '@/ui';

import { Spot } from '../Stage';
import type { PageProps } from './index';
import { MockMap, MockPin, SAMPLE_COUNT, sampleSeal } from './MockMap';

const nothing = () => {};

/** The rings and the pins beside them, in points. It has to fit between the buttons on a small iPhone. */
const SCENE = { width: 262, height: 156 };
/** Where the user is in it. */
const YOU = { x: 80, y: 78 };
const BIG = 76;
/** Larger than its real share of the big ring, or it would be hidden under the user's dot. */
const SMALL = 32;

/** The map, with everything on it that the tour explains. */
export function MapPage({ friends }: PageProps) {
  const theme = useTheme();
  return (
    <View style={styles.page}>
      <MockMap />
      <Spot id={friends ? 'top' : 'topAlone'}>
        <MapTop friends={friends} />
      </Spot>
      <View style={styles.middle}>
        <View style={SCENE}>
          <Spot id="rings" style={styles.rings}>
            <Rings />
          </Spot>
          <Spot id="pins" style={styles.pins}>
            {/* Open, as it is within the small ring. */}
            <View style={{ position: 'absolute', left: 0, top: 30 }}><MockPin open /></View>
            <View style={{ position: 'absolute', left: 82, top: 46 }}><MockPin count={SAMPLE_COUNT} seal={sampleSeal} /></View>
            <View style={{ position: 'absolute', left: 120, top: 4 }}><MockPin friend={friends} /></View>
          </Spot>
          <You />
        </View>
        <View style={styles.tools}>
          <Spot id="tools" style={{ gap: space.m }}>
            <RoundButton icon="eye" size={46} label={strings.map.filter} onPress={nothing} />
            <RoundButton icon="here" size={46} label={strings.map.showMe} onPress={nothing} />
          </Spot>
          <Spot id="plus">
            <RoundButton
              icon="plus" size={60} background={theme.glow} shade={theme.glowShade} tint={theme.onGlow}
              label={strings.map.add} onPress={nothing}
            />
          </Spot>
        </View>
      </View>
      {/* What the real one says with a pin open. */}
      <Spot id="card">
        <Card>
          <View style={{ gap: 2 }}>
            <T variant="heading">{strings.tutorial.sample.otherPlace}</T>
            <T dim>{strings.map.openHint}</T>
          </View>
          <Button kind="primary" icon="camera" label={strings.map.lookAround} onPress={nothing} />
        </Card>
      </Spot>
    </View>
  );
}

/** The buttons along the top of the map. */
export function MapTop({ friends }: PageProps) {
  return (
    <View style={styles.row}>
      <RoundButton icon="photos" size={46} label={strings.map.suggestions} onPress={nothing} />
      <View style={{ flexDirection: 'row', gap: space.m }}>
        {friends && <RoundButton icon="friends" size={46} label={strings.map.friends} onPress={nothing} />}
        <RoundButton icon="settings" size={46} label={strings.map.settings} onPress={nothing} />
      </View>
    </View>
  );
}

function Rings() {
  const color = useTheme().dark ? '255,214,92' : '176,98,20';
  return (
    <Svg width={2 * BIG + 4} height={2 * BIG + 4}>
      <Ring radius={BIG} color={`rgb(${color})`} line={0.55} fill={0.05} />
      <Ring radius={SMALL} color={`rgb(${color})`} line={0.8} fill={0.12} />
    </Svg>
  );
}

function Ring({ radius, color, line, fill }: { radius: number; color: string; line: number; fill: number }) {
  const round = 2 * Math.PI * radius;
  // A whole number of dashes, each 9 points long as on the real map, with a gap after it.
  const each = round / Math.round(round / 16);
  return (
    <Circle
      cx={BIG + 2} cy={BIG + 2} r={radius} fill={color} fillOpacity={fill}
      stroke={color} strokeOpacity={line} strokeWidth={2.5} strokeDasharray={[9, each - 9]}
    />
  );
}

/** Drawn over the pins, as on the real map. */
function You() {
  return (
    <View style={styles.you}>
      <View style={styles.halo} />
      <Image source={require('../../../../assets/images/beam.png')} style={styles.beam} />
      <View style={styles.dot} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, minHeight: 340, padding: space.m, paddingVertical: space.s },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  middle: { flexGrow: 1, minHeight: 156, marginBottom: space.m, alignItems: 'center', justifyContent: 'center' },
  rings: { position: 'absolute', left: YOU.x - BIG - 2, top: YOU.y - BIG - 2 },
  pins: { position: 'absolute', left: 80, top: 12, width: 170, height: 86 },
  you: { position: 'absolute', left: YOU.x - 18, top: YOU.y - 18, width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  // As in YouAreHere.tsx.
  halo: { position: 'absolute', width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(52,120,246,0.25)' },
  beam: { position: 'absolute', left: -42, top: -42, width: 120, height: 120, transform: [{ rotate: '-50deg' }] },
  dot: { width: 22, height: 22, borderRadius: 11, backgroundColor: '#3478F6', borderWidth: 3, borderColor: '#fff' },
  tools: {
    position: 'absolute', left: 0, right: 0, bottom: 0,
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end',
  },
});
