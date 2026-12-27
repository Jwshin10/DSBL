import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/ui';

/** Uneven banks along the edges: horizontal size, vertical size, and centre. */
const BANKS = [
  ['62%', '15%', '12%', '0%'], ['55%', '11%', '82%', '1%'],
  ['26%', '20%', '0%', '27%'], ['22%', '24%', '100%', '36%'],
  ['24%', '22%', '0%', '66%'], ['27%', '19%', '100%', '74%'],
  ['60%', '17%', '20%', '100%'], ['58%', '14%', '88%', '99%'],
] as const;

/** Mist around the edges of the map. It sits under everything that can be tapped but the map. */
export function Fog() {
  const theme = useTheme();
  const mist = (alpha: number) => `rgba(${theme.dark ? '176,164,184' : '214,207,222'},${alpha})`;
  const thick = theme.dark ? 0.42 : 0.7;
  const layers = [
    ...BANKS.map(([w, h, x, y]) =>
      `radial-gradient(ellipse ${w} ${h} at ${x} ${y}, ${mist(thick)} 0%, ${mist(thick * 0.55)} 45%, ${mist(0)} 100%)`),
    `linear-gradient(to bottom, ${mist(thick)} 0%, ${mist(0)} 13%, ${mist(0)} 85%, ${mist(thick)} 100%)`,
    `linear-gradient(to right, ${mist(thick * 0.8)} 0%, ${mist(0)} 13%, ${mist(0)} 87%, ${mist(thick * 0.8)} 100%)`,
  ];
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundImage: layers.join(', ') }]} />;
}
