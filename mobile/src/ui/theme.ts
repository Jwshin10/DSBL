import { useColorScheme } from 'react-native';

/** Faded pastels, like an old photo: creams and browns, with a little caramel, blush and sage. */
export type Theme = {
  dark: boolean;
  background: string;
  surface: string;
  raised: string;
  text: string;
  secondary: string;
  /** Pixel outlines around everything that can be tapped or typed in. */
  line: string;
  /** The darker edge along the bottom of a raised button. */
  shade: string;
  /** An open place, and the one main action on a screen. */
  glow: string;
  onGlow: string;
  glowShade: string;
  /** Something selected or switched on. */
  sea: string;
  onSea: string;
  danger: string;
  /** Laid over the map to give it the colour of old paper. */
  mapTint: string;
};

const dark: Theme = {
  dark: true,
  background: '#241A17',
  surface: '#33251F',
  raised: '#4A372E',
  text: '#FBEBD3',
  secondary: '#CFB09A',
  line: '#A08070',
  shade: '#2B1E18',
  glow: '#E9B384',
  onGlow: '#3B211A',
  glowShade: '#C08A5E',
  sea: '#A9C0A0',
  onSea: '#23301F',
  danger: '#F2A08F',
  mapTint: 'rgba(92,58,40,0.24)',
};

const light: Theme = {
  dark: false,
  background: '#F6EAD7',
  surface: '#FFF8EA',
  raised: '#EFDDC3',
  text: '#4A2F27',
  secondary: '#79594B',
  line: '#6B4636',
  shade: '#D9BE9F',
  glow: '#E9B384',
  onGlow: '#3B211A',
  glowShade: '#CC9163',
  sea: '#A3B797',
  onSea: '#28321F',
  danger: '#A23B2C',
  mapTint: 'rgba(222,176,120,0.2)',
};

export function useTheme(): Theme {
  return useColorScheme() === 'light' ? light : dark;
}

/** Over the camera and photos the look is always dark. */
export const darkTheme = dark;
/** Printed photos and notes are on paper, whatever the mode. */
export const paperTheme = light;

/** For headings and buttons. Longer text uses the system font, which is easier to read. */
export const PIXEL_FONT = 'Jersey10';

export const space = { xs: 4, s: 8, m: 16, l: 24, xl: 32 } as const;
