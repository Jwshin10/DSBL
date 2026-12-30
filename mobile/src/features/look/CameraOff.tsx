import { StyleSheet } from 'react-native';

import { openPhoneSettings } from '@/services/native/system';
import { strings } from '@/strings';
import { Button, darkTheme, PixelBox, space, T } from '@/ui';

/** Says why there is only a gallery, when the camera was refused. */
export function CameraOff() {
  return (
    <PixelBox fill={darkTheme.surface} line={darkTheme.line} style={styles.strip}>
      <T variant="label" color={darkTheme.text} style={styles.text}>{strings.look.cameraOff}</T>
      <Button theme={darkTheme} label={strings.common.openSettings} onPress={openPhoneSettings} />
    </PixelBox>
  );
}

const styles = StyleSheet.create({
  strip: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.s, padding: space.s },
  text: { flexGrow: 1, flexShrink: 1 },
});
