import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { useLifecycle } from '@/features/useLifecycle';
import { strings } from '@/strings';
import { useTheme } from '@/ui';

export default function RootLayout() {
  const theme = useTheme();
  useLifecycle();
  const base = theme.dark ? DarkTheme : DefaultTheme;
  return (
    <ThemeProvider
      value={{
        ...base,
        colors: {
          ...base.colors,
          primary: theme.text,
          background: theme.background,
          card: theme.background,
          text: theme.text,
          border: theme.line,
        },
      }}
    >
      <StatusBar style="auto" />
      <Stack
        screenOptions={{
          headerShadowVisible: false,
          headerBackButtonDisplayMode: 'minimal',
          // On iOS 26 the bar is see-through unless told otherwise, and screens start underneath it.
          headerTransparent: false,
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false, title: strings.map.title }} />
        <Stack.Screen name="onboarding" options={{ headerShown: false, gestureEnabled: false }} />
        <Stack.Screen name="suggestions" options={{ title: strings.suggestions.title }} />
        <Stack.Screen name="add" options={{ title: strings.add.reviewTitle }} />
        <Stack.Screen name="capture" options={{ headerShown: false, presentation: 'fullScreenModal' }} />
        <Stack.Screen name="look" options={{ headerShown: false, presentation: 'fullScreenModal', animation: 'fade' }} />
        <Stack.Screen name="settings" options={{ title: strings.settings.title }} />
        <Stack.Screen name="friends" options={{ title: strings.friends.title }} />
        <Stack.Screen name="nearby" options={{ title: strings.friends.nearby }} />
        <Stack.Screen name="correct" options={{ title: strings.correct.title }} />
        <Stack.Screen name="developer" options={{ title: strings.developer.title }} />
      </Stack>
    </ThemeProvider>
  );
}
