import { useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { strings } from '@/strings';
import { Button, darkTheme, PixelBox, space, T } from '@/ui';

import { CaptionBacking } from './CaptionBacking';

const LINES = 2;

/**
 * A note under its photo or video: two lines, and the rest on request. `children` share its
 * backing, or get their own while the whole note is open in its panel.
 */
export function NoteCaption({ note, active, children }: { note: string; active: boolean; children?: ReactNode }) {
  const { height } = useWindowDimensions();
  const [long, setLong] = useState(false);
  const [open, setOpen] = useState(false);
  // Swiped away: start short again next time.
  if (open && !active) setOpen(false);

  if (open && long) {
    return (
      <>
        <PixelBox fill={darkTheme.surface} line={darkTheme.line} style={styles.panel}>
          <ScrollView style={{ maxHeight: height * 0.4 }}>
            <T color={darkTheme.text}>{note}</T>
          </ScrollView>
        </PixelBox>
        <Button theme={darkTheme} label={strings.look.showLess} onPress={() => setOpen(false)} style={styles.button} />
        {children && <CaptionBacking>{children}</CaptionBacking>}
      </>
    );
  }
  return (
    <CaptionBacking>
      <View>
        <T color="#fff" numberOfLines={LINES} style={styles.shadow}>{note}</T>
        {/* The text above only reports the lines it shows, so an unseen full copy counts them all. */}
        <T
          testID="note-measure"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={styles.measure}
          onTextLayout={(e) => setLong(e.nativeEvent.lines.length > LINES)}
        >
          {note}
        </T>
      </View>
      {long && (
        <Button theme={darkTheme} label={strings.look.readMore} onPress={() => setOpen(true)} style={styles.button} />
      )}
      {children}
    </CaptionBacking>
  );
}

const styles = StyleSheet.create({
  shadow: { textShadowColor: 'rgba(0,0,0,0.8)', textShadowRadius: 8 },
  measure: { position: 'absolute', left: 0, right: 0, top: 0, opacity: 0, pointerEvents: 'none' },
  panel: { padding: space.m },
  button: { alignSelf: 'flex-start' },
});
