import { useColorScheme } from 'react-native';

/** Colours from the app icon: a plum sky, a cream and apricot sun, and a teal sea. */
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
  /** Something selected or switched on. */
  sea: string;
  onSea: string;
  danger: string;
};

const dark: Theme = {
  dark: true,
  background: '#171017',
  surface: '#241A22',
  raised: '#352630',
  text: '#FFF1DC',
  secondary: '#BFA6A6',
  line: '#4A3640',
  glow: '#F4B27A',
  onGlow: '#2E1712',
  sea: '#5FB0A8',
  onSea: '#0C2628',
  danger: '#FF8A7A',
};

const light: Theme = {
  dark: false,
  background: '#FCF5EB',
  surface: '#FFFDF9',
  raised: '#F5E7DB',
  text: '#33202B',
  secondary: '#735861',
  line: '#E5D2C6',
  glow: '#EBA272',
  onGlow: '#2E1712',
  sea: '#2C7773',
  onSea: '#FFFFFF',
  danger: '#B3261E',
};

export function useTheme(): Theme {
  return useColorScheme() === 'light' ? light : dark;
}

/** Over the camera and photos the look is always dark. */
export const darkTheme = dark;

export const space = { xs: 4, s: 8, m: 16, l: 24, xl: 32 } as const;
export const radius = { s: 10, m: 16, l: 24 } as const;
