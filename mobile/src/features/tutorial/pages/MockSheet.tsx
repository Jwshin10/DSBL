import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { PIXEL, PixelFrame, space, useTheme } from '@/ui';

/** Looks like Sheet, which can't be used here as it opens over the whole screen. */
export function MockSheet({ children }: { children: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={styles.sheet}>
      {/* Its lower corners are out of view. */}
      <View style={styles.back}>
        <PixelFrame corner="large" fill={theme.surface} line={theme.line} />
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { overflow: 'hidden', padding: space.l, gap: space.s + 4 },
  back: { position: 'absolute', top: 0, left: 0, right: 0, bottom: -5 * PIXEL },
});
