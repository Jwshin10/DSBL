import { memo } from 'react';
import { PixelRatio } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { useTheme } from '../theme';
import { icons, type IconName, type Tone } from './icons';
import { cellsToPath, isDarkColor } from './shapes';

export type { IconName } from './icons';

const GRID = 16;

type Tones = Record<Tone | 'glint', string>;
/** Inside dark lines. */
const PASTEL: Tones = { caramel: '#DDA777', blush: '#E3AC9C', sage: '#AEBE9C', cream: '#FFF8EA', glint: '#FFF8EA' };
/** Inside light lines. */
const DEEP: Tones = { caramel: '#B9835A', blush: '#B07C72', sage: '#7F9172', cream: '#7A5F50', glint: '#4A372E' };

const paths = new Map<IconName, Record<'line' | 'fill' | 'glint', string>>();
function pathsOf(name: IconName) {
  let known = paths.get(name);
  if (!known) {
    const { rows } = icons[name];
    const of = (mark: string) => cellsToPath(rows, mark, GRID);
    known = { line: of('#'), fill: of('o'), glint: of('-') };
    paths.set(name, known);
  }
  return known;
}

/** Decoration only: whatever it sits in says what it is. */
export const Icon = memo(function Icon({
  name, size = 22, color, tone = icons[name].tone,
}: {
  name: IconName;
  size?: number;
  /** Of the lines. */
  color?: string;
  /** Of the inside, where the icon's own would blend in with what's behind it. */
  tone?: Tone;
}) {
  const theme = useTheme();
  const line = color ?? theme.text;
  const tones = isDarkColor(line) ? PASTEL : DEEP;
  const { line: outline, fill, glint } = pathsOf(name);
  // Every drawn pixel covers a whole number of screen pixels, or edges would blur.
  const ratio = PixelRatio.get();
  const drawn = (Math.max(1, Math.round((size * ratio) / GRID)) * GRID) / ratio;
  return (
    <Svg
      width={drawn}
      height={drawn}
      viewBox={`0 0 ${GRID} ${GRID}`}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {/* Many have no inside or glint: an empty path would still be a native view. */}
      {fill ? <Path d={fill} fill={tones[tone]} /> : null}
      {glint ? <Path d={glint} fill={tones.glint} /> : null}
      <Path d={outline} fill={line} />
    </Svg>
  );
});
