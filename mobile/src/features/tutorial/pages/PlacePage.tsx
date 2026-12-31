import { StyleSheet, View } from 'react-native';

import { strings } from '@/strings';
import { Button, space, T } from '@/ui';
import { formatDistance } from '@/ui/format';

import { Spot } from '../Stage';
import { MockMap, MockPin, SAMPLE_COUNT, SAMPLE_DISTANCE, samplePlace, sampleSeal } from './MockMap';
import { MockSheet } from './MockSheet';

const nothing = () => {};

/** What a tap on one of your own pins opens, while you are far from it. */
export function PlacePage() {
  return (
    <View style={styles.page}>
      <MockMap />
      <View style={styles.map}>
        <MockPin selected count={SAMPLE_COUNT} seal={sampleSeal} />
      </View>
      <MockSheet>
        <T variant="heading">{samplePlace}</T>
        <T dim>{`${strings.common.memories(SAMPLE_COUNT)} · ${strings.map.away(formatDistance(SAMPLE_DISTANCE))}`}</T>
        <T dim>{strings.place.locked}</T>
        <Spot id="directions">
          <Button kind="primary" icon="here" label={strings.place.directions} onPress={nothing} />
        </Spot>
        <Spot id="change" style={{ gap: space.s + 4 }}>
          <Button icon="pencil" label={strings.place.rename} onPress={nothing} />
          <Button icon={sampleSeal} label={strings.seal.change} onPress={nothing} />
          <Button kind="danger" icon="trash" label={strings.place.delete} onPress={nothing} />
        </Spot>
      </MockSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, minHeight: 340 },
  map: { flexGrow: 1, minHeight: 88, alignItems: 'center', justifyContent: 'center' },
});
