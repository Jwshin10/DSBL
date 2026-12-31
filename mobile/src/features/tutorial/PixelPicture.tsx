import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { discPath } from '@/ui/pixel/shapes';

type Scene = 'harbour' | 'hills' | 'garden';
type Layer = { color: string; path: string };

/** The pictures are this many pixels across and down, the shape of a photo. Only the middle shows in a square. */
const ACROSS = 48;
const DOWN = 64;

const box = (x: number, y: number, width: number, height: number) => `M${x} ${y}h${width}v${height}h${-width}z`;
const band = (y: number, height: number) => box(0, y, ACROSS, height);
/** Every other pixel of a row, to blend two colours. */
const dots = (y: number, from = 0) =>
  Array.from({ length: ACROSS / 2 }, (_, i) => box(2 * i + from, y, 1, 1)).join('');
/** Lines of a few pixels, such as light on water or grass: x, y and width of each. */
const lines = (...all: [number, number, number][]) => all.map(([x, y, width]) => box(x, y, width, 1)).join('');
/** Land up to a wavy edge around row `top`. */
const land = (top: number, height: number, length: number, shift: number) =>
  Array.from({ length: ACROSS / 2 }, (_, i) => {
    const y = Math.round(top - height * Math.sin(((2 * i + shift) / length) * 2 * Math.PI));
    return box(2 * i, y, 2, DOWN - y);
  }).join('');
const cloud = (x: number, y: number) => box(x + 2, y, 5, 1) + box(x, y + 1, 11, 1) + box(x - 2, y + 2, 15, 1);
const tree = (x: number, y: number) => box(x + 2, y, 2, 2) + box(x + 1, y + 2, 4, 2) + box(x, y + 4, 6, 3);
/** Four petals around a middle that is left open. */
const flower = (x: number, y: number) => box(x + 1, y, 1, 3) + box(x, y + 1, 3, 1);

const scenes: Record<Scene, Layer[]> = {
  harbour: [
    { color: '#E9B9A0', path: band(0, 34) },
    { color: '#D9A497', path: band(0, 13) + dots(13) + dots(14, 1) },
    { color: '#F3CFA4', path: band(24, 10) + dots(23) + dots(22, 1) },
    { color: '#F6DDBB', path: cloud(6, 15) + cloud(30, 19) },
    { color: '#FFF3D6', path: discPath(11, 27, 24) },
    { color: '#A98A86', path: box(0, 32, 9, 2) + box(2, 31, 5, 1) + box(40, 32, 8, 2) + box(43, 30, 3, 2) },
    { color: '#7F9BA0', path: band(34, 30) },
    { color: '#6C878F', path: band(46, 18) + dots(45) + dots(44, 1) },
    {
      color: '#F3D9B0',
      path: lines([28, 35, 9], [26, 37, 6], [34, 37, 4], [29, 39, 7], [27, 41, 3], [33, 41, 5], [30, 44, 4], [32, 48, 3]),
    },
    { color: '#93AEB0', path: lines([2, 37, 5], [12, 40, 4], [41, 40, 5], [18, 47, 5], [38, 51, 6], [26, 55, 5], [40, 59, 5]) },
    // A sailing boat.
    { color: '#FFF8EA', path: Array.from({ length: 5 }, (_, i) => box(13 - i, 25 + 2 * i, i + 1, 2)).join('') },
    { color: '#C98B78', path: box(15, 27, 1, 2) + box(15, 29, 2, 2) + box(15, 31, 3, 3) },
    { color: '#5A3D33', path: box(14, 24, 1, 12) + box(8, 36, 13, 1) + box(9, 37, 11, 1) + box(10, 38, 9, 1) },
    // The pier.
    { color: '#5A3D33', path: box(3, 52, 2, 12) + box(12, 52, 2, 12) + box(21, 52, 2, 8) + box(4, 44, 1, 6) + box(13, 44, 1, 6) + box(22, 44, 1, 6) },
    { color: '#8B6350', path: box(0, 45, 23, 1) + box(0, 50, 25, 3) },
    { color: '#B98E70', path: box(0, 50, 25, 1) },
  ],
  hills: [
    { color: '#C5D3CB', path: band(0, 64) },
    { color: '#DCE0CC', path: band(17, 24) + dots(16) + dots(15, 1) },
    { color: '#FFF8EA', path: cloud(8, 13) + cloud(29, 17) },
    { color: '#F3D9A8', path: discPath(7, 35, 11) },
    { color: '#B3C2B6', path: land(29, 5, 40, 4) },
    { color: '#9DB08F', path: land(36, 4, 54, 30) },
    { color: '#86996F', path: land(44, 3, 62, 8) },
    { color: '#5F7355', path: tree(4, 33) + tree(10, 35) + tree(36, 38) + tree(41, 36) + tree(30, 41) },
    { color: '#5A3D33', path: box(6, 40, 2, 2) + box(12, 42, 2, 2) + box(38, 45, 2, 2) + box(43, 43, 2, 2) + box(32, 48, 2, 2) },
    // A path to a small house.
    { color: '#E3CDA4', path: box(20, 45, 2, 3) + box(19, 48, 3, 3) + box(20, 51, 4, 3) + box(22, 54, 5, 4) + box(20, 58, 7, 6) },
    { color: '#FFF3DC', path: box(18, 39, 8, 6) },
    { color: '#B5705F', path: box(19, 35, 6, 1) + box(18, 36, 8, 1) + box(17, 37, 10, 2) },
    { color: '#5A3D33', path: box(20, 42, 2, 3) + box(23, 40, 2, 2) },
    { color: '#9DB08F', path: lines([3, 50, 3], [10, 54, 3], [36, 53, 4], [31, 58, 3], [6, 60, 4], [42, 60, 3]) },
  ],
  garden: [
    { color: '#CFDAD0', path: band(0, 64) },
    { color: '#E7E4CC', path: band(15, 16) + dots(14) + dots(13, 1) },
    { color: '#FFF8EA', path: cloud(28, 12) },
    { color: '#8CA07C', path: land(26, 2, 12, 0) },
    { color: '#74896A', path: land(31, 1, 8, 2) },
    // A blossom tree.
    { color: '#6E4B3D', path: box(10, 26, 3, 16) + box(8, 28, 2, 1) + box(13, 25, 3, 1) },
    { color: '#D9A093', path: discPath(18, 2, 11) },
    { color: '#EBC3B4', path: discPath(11, 4, 12) + box(15, 17, 2, 2) + box(13, 23, 3, 1) },
    // The fence.
    {
      color: '#FFF3DC',
      path: band(35, 1) + band(39, 1) + Array.from({ length: 8 }, (_, i) => box(6 * i + 2, 33, 2, 9)).join(''),
    },
    { color: '#9DB385', path: band(42, 22) },
    { color: '#E3CDA4', path: box(24, 42, 6, 4) + box(23, 46, 8, 5) + box(21, 51, 11, 6) + box(18, 57, 16, 7) },
    { color: '#7E9668', path: lines([2, 45, 3], [15, 47, 3], [36, 46, 3], [43, 53, 3], [6, 55, 4], [38, 61, 4]) },
    { color: '#C97F78', path: flower(5, 47) + flower(12, 51) + flower(35, 49) + flower(41, 56) + flower(8, 59) },
    { color: '#E9B384', path: flower(17, 44) + flower(40, 44) + flower(3, 52) + flower(44, 49) + flower(35, 57) },
    { color: '#FFF8EA', path: flower(10, 45) + flower(16, 53) + flower(39, 52) + flower(45, 60) },
  ],
};

/** A made-up photo for the tutorial. Fills its parent when it is given no size. */
export const PixelPicture = memo(function PixelPicture({ scene, size }: { scene: Scene; size?: number }) {
  return (
    <View style={size === undefined ? StyleSheet.absoluteFill : { width: size, height: size }}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${ACROSS} ${DOWN}`} preserveAspectRatio="xMidYMid slice">
        {scenes[scene].map(({ color, path }, i) => <Path key={i} d={path} fill={color} />)}
      </Svg>
    </View>
  );
});
