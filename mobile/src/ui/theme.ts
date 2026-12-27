import { useColorScheme } from 'react-native';

export type Theme = {
  dark: boolean;
  background: string;
  surface: string;
  raised: string;
  text: string;
  secondary: string;
  line: string;
  /** An open place, and the one main action on a screen. */
  glow: string;
  onGlow: string;
  danger: string;
};

const dark: Theme = {
  dark: true,
  background: '#0F0E0D',
  surface: '#1B1917',
  raised: '#292622',
  text: '#F6F1E9',
  secondary: '#ABA397',
  line: '#37332E',
  glow: '#F4B860',
  onGlow: '#241704',
  danger: '#FF8A7A',
};

const light: Theme = {
  dark: false,
  background: '#FAF7F2',
  surface: '#FFFFFF',
  raised: '#F0EBE2',
  text: '#201C17',
  secondary: '#6B6357',
  line: '#E0D9CD',
  glow: '#F0AC48',
  onGlow: '#241704',
  danger: '#B3261E',
};

export function useTheme(): Theme {
  return useColorScheme() === 'light' ? light : dark;
}

/** Over the camera and photos the look is always dark. */
export const darkTheme = dark;

export const space = { xs: 4, s: 8, m: 16, l: 24, xl: 32 } as const;
export const radius = { s: 10, m: 16, l: 24 } as const;
