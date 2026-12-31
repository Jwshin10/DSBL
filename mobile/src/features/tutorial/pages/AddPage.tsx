import { StyleSheet, View } from 'react-native';

import { strings } from '@/strings';
import { Button, space, T } from '@/ui';

import { Spot } from '../Stage';
import type { PageProps } from './index';
import { MapTop } from './MapPage';
import { MockMap } from './MockMap';
import { MockSheet } from './MockSheet';

const nothing = () => {};

/** What the plus on the map opens. */
export function AddPage({ friends }: PageProps) {
  return (
    <View style={styles.page}>
      <MockMap />
      <View style={styles.map}>
        <MapTop friends={friends} />
      </View>
      <MockSheet>
        <T variant="heading">{strings.add.title}</T>
        <Spot id="choices" style={{ gap: space.s + 4 }}>
          <Button icon="camera" label={strings.add.photo} onPress={nothing} />
          <Button icon="video" label={strings.add.video} onPress={nothing} />
          <Button icon="note" label={strings.add.note} onPress={nothing} />
          <Button icon="photos" label={strings.add.fromPhotos} onPress={nothing} />
        </Spot>
      </MockSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, minHeight: 340 },
  map: { flexGrow: 1, paddingHorizontal: space.m, paddingVertical: space.s },
});
