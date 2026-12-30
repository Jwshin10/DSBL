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
/**
 * The label behind the words over a photo or video. Its opacity is for the whole frame, never the
 * words. The text stays at 4.5:1 or better even over pure white.
 */
export const captionBacking = { fill: dark.surface, line: dark.line, opacity: 0.8 } as const;
/** Printed photos and notes are on paper, whatever the mode. */
export const paperTheme = light;

/**
 * What can be drawn with, in the order `core/doodle.ts` numbers them: white, yellow, red, green,
 * blue, black, orange and pink. They look the same in both modes. Each has a shadow that sets it apart from a
 * picture of its own colour.
 */
export const doodlePalette = [
  { value: '#FFFFFF', shadow: 'rgba(36,26,23,0.6)' },
  { value: '#FFD60A', shadow: 'rgba(36,26,23,0.6)' },
  { value: '#E5322D', shadow: 'rgba(36,26,23,0.6)' },
  { value: '#22A447', shadow: 'rgba(36,26,23,0.6)' },
  { value: '#1763D6', shadow: 'rgba(36,26,23,0.6)' },
  { value: '#111111', shadow: 'rgba(255,248,234,0.75)' },
  { value: '#FF8A00', shadow: 'rgba(36,26,23,0.6)' },
  { value: '#FF5FA2', shadow: 'rgba(36,26,23,0.6)' },
] as const;

/** Brown paper, for a drawing that goes with a note. Every colour above shows on it. */
export const kraft = '#BA9A7D';

/** For headings and buttons. Longer text uses the system font, which is easier to read. */
export const PIXEL_FONT = 'Jersey10';

export const space = { xs: 4, s: 8, m: 16, l: 24, xl: 32 } as const;
