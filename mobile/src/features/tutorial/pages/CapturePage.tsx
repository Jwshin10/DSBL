import { StyleSheet, View } from 'react-native';

import { strings } from '@/strings';
import { Button, darkTheme, paperTheme, PixelDisc, RoundButton, space } from '@/ui';

import { PixelPicture } from '../PixelPicture';
import { Spot } from '../Stage';

const nothing = () => {};

// As in CaptureScreen.tsx.
const FLIP_SIZE = 56;
const SHUTTER = 80;
const SHUTTER_INNER = 56;

/** The camera, ready for a photo. */
export function CapturePage() {
  return (
    <View style={styles.page}>
      <View style={styles.viewfinder}>
        <View style={styles.preview}>
          <PixelPicture scene="harbour" />
        </View>
      </View>
      <Spot id="flash" style={styles.top}>
        <RoundButton icon="close" size={44} theme={darkTheme} background={darkTheme.raised} label={strings.common.close} onPress={nothing} />
        <RoundButton icon="flashOff" size={44} theme={darkTheme} background={darkTheme.raised} label={strings.capture.flash.off} onPress={nothing} />
      </Spot>
      <Spot id="shutter" style={styles.bottom}>
        <View style={styles.modes}>
          <Button label={strings.capture.modes.photo} theme={darkTheme} selected onPress={nothing} style={styles.mode} />
          <Button label={strings.capture.modes.video} theme={darkTheme} selected={false} onPress={nothing} style={styles.mode} />
        </View>
        <View style={styles.controls}>
          {/* As wide as the switch button, so the shutter stays centred. */}
          <View style={{ width: FLIP_SIZE }} />
          <View style={styles.shutter}>
            <PixelDisc size={SHUTTER} fill={paperTheme.surface} line={paperTheme.line} shade={paperTheme.shade} />
            <View style={{ width: SHUTTER_INNER, height: SHUTTER_INNER }}>
              <PixelDisc size={SHUTTER_INNER} fill={paperTheme.raised} line={paperTheme.line} />
            </View>
          </View>
          <RoundButton icon="flip" size={FLIP_SIZE} theme={darkTheme} background={darkTheme.raised} label={strings.capture.flip} onPress={nothing} />
        </View>
      </Spot>
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flexGrow: 1, minHeight: 340, backgroundColor: '#000', justifyContent: 'space-between',
    paddingHorizontal: space.m, paddingTop: space.s, paddingBottom: space.m,
  },
  viewfinder: { ...StyleSheet.absoluteFill, overflow: 'hidden', justifyContent: 'center' },
  preview: { width: '100%', aspectRatio: 3 / 4 },
  top: { flexDirection: 'row', justifyContent: 'space-between' },
  bottom: { alignSelf: 'center', alignItems: 'center', gap: space.m },
  modes: { flexDirection: 'row', gap: space.s },
  mode: { width: 128 },
  controls: { flexDirection: 'row', alignItems: 'center', gap: space.xl },
  shutter: { width: SHUTTER, height: SHUTTER, alignItems: 'center', justifyContent: 'center' },
});
