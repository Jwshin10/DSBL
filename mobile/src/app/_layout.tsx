import { Jersey10_400Regular } from '@expo-google-fonts/jersey-10/400Regular';
import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { useLifecycle } from '@/features/useLifecycle';
import { strings } from '@/strings';
import { PIXEL_FONT, useTheme } from '@/ui';

void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  // Comes with the app. Should it fail, everything still works in the system font.
  const [loaded, error] = useFonts({ [PIXEL_FONT]: Jersey10_400Regular });
  const ready = loaded || error !== null;
  useEffect(() => {
    if (ready) SplashScreen.hide();
  }, [ready]);
  return ready && <Screens />;
}

function Screens() {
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
          headerTitleStyle: { fontFamily: PIXEL_FONT, fontSize: 26 },
          headerBackButtonDisplayMode: 'minimal',
          // On iOS 26 the bar is see-through unless told otherwise, and screens start underneath it.
          headerTransparent: false,
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false, title: strings.map.title }} />
        <Stack.Screen name="onboarding" options={{ headerShown: false, gestureEnabled: false }} />
        <Stack.Screen name="tutorial" options={{ headerShown: false, gestureEnabled: false, title: strings.tutorial.title }} />
        <Stack.Screen name="suggestions" options={{ title: strings.suggestions.title }} />
        <Stack.Screen name="add" options={{ title: strings.add.reviewTitle }} />
        <Stack.Screen name="capture" options={{ headerShown: false, presentation: 'fullScreenModal' }} />
        <Stack.Screen name="look" options={{ headerShown: false, presentation: 'fullScreenModal', animation: 'fade' }} />
        <Stack.Screen name="settings" options={{ title: strings.settings.title }} />
        <Stack.Screen name="legal" options={{ title: strings.settings.privacy }} />
        <Stack.Screen name="friends" options={{ title: strings.friends.title }} />
        <Stack.Screen name="profile" options={{ title: strings.profile.title }} />
        <Stack.Screen name="avatar" options={{ title: strings.avatar.title }} />
        <Stack.Screen name="nearby" options={{ title: strings.friends.nearby }} />
        <Stack.Screen name="correct" options={{ title: strings.correct.title }} />
        <Stack.Screen name="developer" options={{ title: strings.developer.title }} />
      </Stack>
    </ThemeProvider>
  );
}
