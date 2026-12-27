import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import type { ReactNode } from 'react';
import {
  ActivityIndicator, KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, Text, View,
  type StyleProp, type TextProps, type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { strings } from '@/strings';

import { radius, space, useTheme, type Theme } from './theme';

export * from './theme';

type Symbol = Extract<SymbolViewProps['name'], string>;

export function Icon({ name, size = 22, color }: { name: Symbol; size?: number; color?: string }) {
  const theme = useTheme();
  return (
    <SymbolView
      name={name}
      size={size}
      tintColor={color ?? theme.text}
      style={{ width: size, height: size }}
      accessibilityElementsHidden
    />
  );
}

const variants = {
  title: { fontSize: 28, fontWeight: '700', lineHeight: 34 },
  heading: { fontSize: 20, fontWeight: '600', lineHeight: 25 },
  body: { fontSize: 17, lineHeight: 23 },
  small: { fontSize: 14, lineHeight: 19 },
} as const;

export function T({
  variant = 'body', dim, color, center, style, ...props
}: TextProps & { variant?: keyof typeof variants; dim?: boolean; color?: string; center?: boolean }) {
  const theme = useTheme();
  return (
    <Text
      accessibilityRole={variant === 'title' || variant === 'heading' ? 'header' : undefined}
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

export function Button({
  label, onPress, kind = 'secondary', icon, disabled, busy, selected, style, theme: forced, hint,
}: {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'secondary' | 'plain' | 'danger';
  icon?: Symbol;
  disabled?: boolean;
  busy?: boolean;
  /** One of several choices, or something that is on. */
  selected?: boolean;
  style?: StyleProp<ViewStyle>;
  theme?: Theme;
  hint?: string;
}) {
  const current = useTheme();
  const theme = forced ?? current;
  const background = { primary: theme.glow, secondary: theme.raised, plain: 'transparent', danger: theme.raised }[kind];
  const color = { primary: theme.onGlow, secondary: theme.text, plain: theme.text, danger: theme.danger }[kind];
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
        { backgroundColor: background, opacity: disabled ? 0.4 : pressed ? 0.7 : 1 },
        selected && { boxShadow: `inset 0 0 0 2px ${theme.glow}` },
        style,
      ]}
    >
      {busy ? <ActivityIndicator color={color} /> : icon && <Icon name={icon} size={20} color={color} />}
      <T color={color} center style={styles.buttonLabel}>
        {label}
      </T>
    </Pressable>
  );
}

export function RoundButton({
  icon, label, onPress, size = 52, badge, tint, background, disabled,
}: {
  icon: Symbol;
  label: string;
  onPress: () => void;
  size?: number;
  badge?: number;
  tint?: string;
  background?: string;
  disabled?: boolean;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [
        styles.round,
        {
          width: size, height: size, borderRadius: size / 2,
          backgroundColor: background ?? theme.surface,
          opacity: disabled ? 0.4 : pressed ? 0.7 : 1,
        },
      ]}
    >
      <Icon name={icon} size={size * 0.42} color={tint} />
      {badge ? (
        <View style={[styles.badge, { backgroundColor: theme.glow }]}>
          <Text maxFontSizeMultiplier={1.2} style={[styles.badgeText, { color: theme.onGlow }]}>
            {badge > 99 ? '99+' : badge}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

/** Scrolls when the text size is large, with an optional area fixed at the bottom. */
export function Screen({
  children, footer, padded = true, center, headerHeight = 0,
}: {
  children: ReactNode;
  /** Stays above the keyboard. */
  footer?: ReactNode;
  /** Space the navigation bar takes, for screens with a footer and one. */
  headerHeight?: number;
  padded?: boolean;
  center?: boolean;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView
      behavior="padding"
      enabled={Boolean(footer)}
      keyboardVerticalOffset={headerHeight}
      style={{ flex: 1, backgroundColor: theme.background }}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets={!footer}
        contentContainerStyle={[
          padded && { padding: space.m, gap: space.m },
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
      <RoundButton icon="xmark" size={40} label={strings.common.close} background={theme.raised} onPress={onClose} />
    </View>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  return <View style={[styles.card, { backgroundColor: theme.surface }, style]}>{children}</View>;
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
        <ScrollView
          style={[styles.sheet, { backgroundColor: theme.surface }]}
          contentContainerStyle={{ padding: space.l, paddingBottom: insets.bottom + space.l, gap: space.s + 4 }}
          keyboardShouldPersistTaps="handled"
        >
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export const inputStyle = (theme: Theme) => ({
  backgroundColor: theme.raised,
  color: theme.text,
  borderRadius: radius.s,
  paddingHorizontal: space.m,
  paddingVertical: 12,
  fontSize: 17,
  minHeight: 48,
});

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.s,
    minHeight: 50, paddingVertical: 12, paddingHorizontal: space.m, borderRadius: radius.m,
  },
  buttonLabel: { fontWeight: '600', flexShrink: 1 },
  round: {
    alignItems: 'center', justifyContent: 'center',
    shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 8, shadowOffset: { width: 0, height: 2 },
  },
  badge: {
    position: 'absolute', top: -4, right: -4, minWidth: 22, height: 22, borderRadius: 11,
    paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center',
  },
  badgeText: { fontSize: 12, fontWeight: '700' },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: space.m, paddingHorizontal: space.m, paddingBottom: space.s },
  card: { borderRadius: radius.l, padding: space.m, gap: space.s + 4 },
  message: { padding: space.l, gap: space.s + 4, alignItems: 'stretch' },
  sheet: { flexGrow: 0, maxHeight: '85%', borderTopLeftRadius: radius.l, borderTopRightRadius: radius.l },
});
