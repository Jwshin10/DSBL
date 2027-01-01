import type { ReactNode } from 'react';
import {
  ActivityIndicator, KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
  type StyleProp, type TextInputProps, type TextProps, type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { strings } from '@/strings';

import { Icon, type IconName } from './pixel/Icon';
import { PIXEL, PixelBox, PixelDisc, PixelFrame } from './pixel/PixelBox';
import { PIXEL_FONT, space, useTheme, type Theme } from './theme';

export * from './pixel/Avatar';
export * from './pixel/Icon';
export * from './pixel/PixelBox';
export * from './theme';

// The pixel font is small for its size, so its sizes are larger than they look.
const variants = {
  title: { fontFamily: PIXEL_FONT, fontSize: 38, lineHeight: 38 },
  heading: { fontFamily: PIXEL_FONT, fontSize: 27, lineHeight: 28 },
  label: { fontFamily: PIXEL_FONT, fontSize: 23, lineHeight: 25 },
  body: { fontSize: 17, lineHeight: 23 },
  small: { fontSize: 14, lineHeight: 19 },
} as const;

/** How far the iPhone's text size may enlarge the pixel font, which is large already. Other text grows freely. */
const PIXEL_FONT_MOST = 1.6;

export function T({
  variant = 'body', dim, color, center, style, ...props
}: TextProps & { variant?: keyof typeof variants; dim?: boolean; color?: string; center?: boolean }) {
  const theme = useTheme();
  return (
    <Text
      accessibilityRole={variant === 'title' || variant === 'heading' ? 'header' : undefined}
      maxFontSizeMultiplier={'fontFamily' in variants[variant] ? PIXEL_FONT_MOST : undefined}
      {...props}
      style={[
        variants[variant],
        { color: color ?? (dim ? theme.secondary : theme.text) },
        center && { textAlign: 'center' },
        style,
      ]}
    />
  );
}

/** Icons that show by themselves that something is chosen. Other chosen buttons get a tick. */
const SAYS_SELECTED = new Set<IconName | undefined>(['radioOn', 'boxOn']);

export function Button({
  label, onPress, kind = 'secondary', icon, disabled, busy, selected, style, theme: forced, hint,
}: {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'secondary' | 'plain' | 'danger';
  icon?: IconName;
  disabled?: boolean;
  busy?: boolean;
  /** One of several choices, or something that is on. It stays pressed in. */
  selected?: boolean;
  style?: StyleProp<ViewStyle>;
  theme?: Theme;
  hint?: string;
}) {
  const current = useTheme();
  const theme = forced ?? current;
  const plain = kind === 'plain';
  const on = selected && !plain;
  const look = {
    primary: { fill: theme.glow, color: theme.onGlow, shade: theme.glowShade },
    secondary: { fill: theme.raised, color: theme.text, shade: theme.shade },
    danger: { fill: theme.raised, color: theme.danger, shade: theme.shade },
    plain: { fill: 'transparent', color: theme.text, shade: undefined },
  }[kind];
  const color = on ? theme.onSea : look.color;
  const off = disabled || busy;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ disabled: off, busy, selected }}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { opacity: disabled ? 0.4 : plain && pressed ? 0.6 : 1 },
        !plain && pressed && styles.pressed,
        style,
      ]}
    >
      {({ pressed }) => (
        <>
          {!plain && (
            <PixelFrame
              fill={on ? theme.sea : look.fill}
              line={theme.line}
              shade={on || pressed ? undefined : look.shade}
            />
          )}
          {busy ? <ActivityIndicator color={color} /> : icon && (
            // The main action is caramel, and so are many icons.
            <Icon name={icon} size={24} color={color} tone={kind === 'primary' ? 'cream' : undefined} />
          )}
          <T variant="label" color={color} center style={styles.buttonLabel}>
            {label}
          </T>
          {on && !SAYS_SELECTED.has(icon) && (
            <View style={styles.tick}>
              <Icon name="check" size={16} color={color} />
            </View>
          )}
        </>
      )}
    </Pressable>
  );
}

export function RoundButton({
  icon, label, onPress, size = 52, badge, tint, background, shade, disabled, theme: forced,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  size?: number;
  badge?: number;
  tint?: string;
  background?: string;
  shade?: string;
  disabled?: boolean;
  theme?: Theme;
}) {
  const current = useTheme();
  const theme = forced ?? current;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [styles.round, { width: size, height: size }, pressed && styles.pressed]}
    >
      {({ pressed }) => (
        <>
          <PixelDisc
            size={size}
            fill={background ?? theme.surface}
            line={theme.line}
            shade={pressed ? undefined : (shade ?? theme.shade)}
          />
          {/* Fading the whole button would let the map show through it. */}
          <View style={{ opacity: disabled ? 0.4 : 1, marginBottom: PIXEL }}>
            <Icon name={icon} size={size * 0.5} color={tint ?? theme.text} />
          </View>
          {badge ? (
            <PixelBox fill={theme.glow} line={theme.line} style={styles.badge}>
              <Text maxFontSizeMultiplier={1.2} style={[styles.badgeText, { color: theme.onGlow }]}>
                {badge > 99 ? '99+' : badge}
              </Text>
            </PixelBox>
          ) : null}
        </>
      )}
    </Pressable>
  );
}

/** A switch. Its knob changes sides and shows a tick, so it doesn't depend on colour. */
export function Toggle({
  label, body, value, disabled, onChange,
}: {
  label: string;
  body?: string;
  value: boolean;
  disabled?: boolean;
  onChange: (value: boolean) => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityHint={body}
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      onPress={() => onChange(!value)}
      style={styles.toggle}
    >
      <View style={{ flex: 1 }}>
        <T>{label}</T>
        {body && <T dim variant="small">{body}</T>}
      </View>
      <PixelBox
        fill={value ? theme.sea : theme.raised}
        line={theme.line}
        style={[styles.track, { alignItems: value ? 'flex-end' : 'flex-start', opacity: disabled ? 0.4 : 1 }]}
      >
        <PixelBox fill={theme.surface} line={theme.line} style={styles.knob}>
          {value && <Icon name="check" size={16} />}
        </PixelBox>
      </PixelBox>
    </Pressable>
  );
}

/** A text field. `style` applies to the text, such as a minimum height. */
export function Input({ style, ...props }: TextInputProps) {
  const theme = useTheme();
  return (
    <PixelBox fill={theme.surface} line={theme.line}>
      <TextInput
        placeholderTextColor={theme.secondary}
        selectionColor={theme.sea}
        {...props}
        style={[styles.input, { color: theme.text }, style]}
      />
    </PixelBox>
  );
}

/** A card with its heading above it. */
export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ gap: space.s }}>
      <T variant="heading">{title}</T>
      <Card>{children}</Card>
    </View>
  );
}

/** Scrolls when the text size is large, with an optional area fixed at the bottom. */
export function Screen({
  children, footer, center,
}: {
  children: ReactNode;
  /** Stays above the keyboard. */
  footer?: ReactNode;
  center?: boolean;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView
      behavior="padding"
      enabled={Boolean(footer)}
      style={{ flex: 1, backgroundColor: theme.background }}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets={!footer}
        contentContainerStyle={[
          { padding: space.m, gap: space.m },
          center && { flexGrow: 1, justifyContent: 'center' },
          !footer && { paddingBottom: insets.bottom + space.l },
        ]}
      >
        {children}
      </ScrollView>
      {footer && (
        <View style={{ padding: space.m, paddingBottom: insets.bottom + space.m, gap: space.s }}>
          {footer}
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

/** Title bar for full-screen modals that aren't routes. */
export function TopBar({ title, onClose }: { title: string; onClose: () => void }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[styles.topBar, { paddingTop: insets.top + space.s, backgroundColor: theme.background }]}
    >
      <T variant="heading" style={{ flex: 1 }}>
        {title}
      </T>
      <RoundButton icon="close" size={40} label={strings.common.close} background={theme.raised} onPress={onClose} />
    </View>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  return (
    <PixelBox corner="large" fill={theme.surface} line={theme.line} style={[styles.card, style]}>
      {children}
    </PixelBox>
  );
}

export function Message({ title, body, children }: { title: string; body?: string; children?: ReactNode }) {
  return (
    <View style={styles.message}>
      <T variant="heading" center>
        {title}
      </T>
      {body && (
        <T dim center>
          {body}
        </T>
      )}
      {children}
    </View>
  );
}

export function Sheet({
  visible, onClose, onClosed, children,
}: {
  visible: boolean;
  onClose: () => void;
  /** After it is gone. iOS can't show another full-screen view until then. */
  onClosed?: () => void;
  children: ReactNode;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} onDismiss={onClosed}>
      <KeyboardAvoidingView
        behavior="padding"
        style={{ flex: 1, justifyContent: 'flex-end' }}
        accessibilityViewIsModal
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={strings.common.close}
          style={StyleSheet.absoluteFill}
          onPress={onClose}
        />
        <View style={styles.sheet}>
          {/* Its lower corners are out of view. */}
          <View style={styles.sheetBack}>
            <PixelFrame corner="large" fill={theme.surface} line={theme.line} />
          </View>
          <ScrollView
            style={{ flexGrow: 0 }}
            contentContainerStyle={{ padding: space.l, paddingBottom: insets.bottom + space.l, gap: space.s + 4 }}
            keyboardShouldPersistTaps="handled"
          >
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.s + 2,
    // The darker edge takes up the bottom, so what's inside sits a little higher.
    minHeight: 50, paddingTop: 10, paddingBottom: 10 + 2 * PIXEL, paddingHorizontal: space.m,
  },
  buttonLabel: { flexShrink: 1 },
  tick: { position: 'absolute', right: 6, top: 0, bottom: 2 * PIXEL, justifyContent: 'center' },
  pressed: { transform: [{ translateY: PIXEL }] },
  round: { alignItems: 'center', justifyContent: 'center' },
  badge: {
    position: 'absolute', top: -6, right: -8, minWidth: 24, height: 24,
    paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center',
  },
  badgeText: { fontFamily: PIXEL_FONT, fontSize: 18, lineHeight: 19 },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: 44 },
  track: { width: 56, height: 32, padding: 4, justifyContent: 'center' },
  knob: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center' },
  input: { paddingHorizontal: space.m, paddingVertical: 12, fontSize: 17, minHeight: 48 },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: space.m, paddingHorizontal: space.m, paddingBottom: space.s },
  card: { padding: space.m, gap: space.s + 4 },
  message: { padding: space.l, gap: space.s + 4, alignItems: 'stretch' },
  sheet: { maxHeight: '85%', overflow: 'hidden' },
  sheetBack: { position: 'absolute', top: 0, left: 0, right: 0, bottom: -5 * PIXEL },
});
