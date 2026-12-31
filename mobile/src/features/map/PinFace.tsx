import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Icon, PIXEL_FONT, PixelDisc, useTheme, type IconName } from '@/ui';

const BADGE = 22;

/** What a pin looks like: on the map, and in the tutorial. `children` go behind it. */
export function PinFace({
  open, count = 1, seal, friend, selected, children,
}: {
  open?: boolean;
  count?: number;
  seal?: IconName | null;
  /** Someone else's. */
  friend?: boolean;
  selected?: boolean;
  children?: ReactNode;
}) {
  const theme = useTheme();
  // Whose it is, the lock and a number need more room.
  const size = (selected ? 48 : 40) + (friend && count > 1 ? 8 : 0);
  const color = open ? theme.onGlow : theme.text;
  return (
    <View style={[styles.pin, { width: size, height: size }]}>
      {children}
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
      {count > 1 && <Text allowFontScaling={false} style={[styles.count, { color }]}>{count}</Text>}
      {seal && (
        <View style={styles.seal}>
          <PixelDisc size={BADGE} fill={theme.surface} line={theme.line} />
          <Icon name={seal} size={16} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  // The icons have room around them already.
  pin: { alignItems: 'center', justifyContent: 'center', flexDirection: 'row', paddingBottom: 2 },
  beside: { marginLeft: -3 },
  seal: {
    position: 'absolute', top: -8, right: -9, width: BADGE, height: BADGE,
    alignItems: 'center', justifyContent: 'center',
  },
  count: { fontFamily: PIXEL_FONT, fontSize: 17, lineHeight: 18, marginLeft: 1 },
});
