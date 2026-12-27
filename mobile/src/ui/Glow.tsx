import { View, type StyleProp, type ViewStyle } from 'react-native';

/** The warm yellow of memories waiting to be found. */
export const GLOW = { core: '#FFF6D6', body: '#FFD65C', rgb: '255,204,77' } as const;

/** A soft round light, brightest in the middle and gone at its edge. */
export function Glow({
  size, strength = 1, color = GLOW.rgb, style,
}: { size: number; strength?: number; color?: string; style?: StyleProp<ViewStyle> }) {
  const at = (alpha: number) => `rgba(${color},${(alpha * strength).toFixed(3)})`;
  return (
    <View
      style={[
        {
          width: size, height: size,
          backgroundImage: `radial-gradient(circle closest-side, ${at(1)} 0%, ${at(0.55)} 35%, ${at(0.18)} 68%, ${at(0)} 100%)`,
        },
        style,
      ]}
    />
  );
}
