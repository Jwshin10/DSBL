import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { captionBacking, PixelFrame, space } from '@/ui';

/** One dark label behind the words on a photo or video. Touches around them reach the picture. */
export function CaptionBacking({ children }: { children: ReactNode }) {
  return (
    <View testID="caption-backing" pointerEvents="box-none" style={styles.box}>
      {/* The frame fades as one piece: its bars overlap, so a see-through colour would stack. */}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: captionBacking.opacity }]}>
        <PixelFrame fill={captionBacking.fill} line={captionBacking.line} />
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { padding: space.s, gap: space.s },
});
