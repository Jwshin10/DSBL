import { turnBetween } from './aim';
import { project } from './mapFrame';
import type { Coordinate } from './types';

export type Area = { left: number; top: number; right: number; bottom: number };

/**
 * Which way one place lies from another on a flat map with north up, in degrees clockwise from up.
 * Far apart, that isn't the compass direction to set off in.
 */
export function mapAngle(from: Coordinate, to: Coordinate): number {
  const a = project(from);
  const b = project(to);
  const across = b.x - a.x;
  return (Math.atan2(across - Math.round(across), a.y - b.y) * 180) / Math.PI;
}

/** Where the edge of an area is met going from its middle at `angle` (degrees clockwise from up). */
export function edgePoint(angle: number, area: Area): { x: number; y: number } {
  'worklet';
  const dx = Math.sin((angle * Math.PI) / 180);
  const dy = -Math.cos((angle * Math.PI) / 180);
  const w = (area.right - area.left) / 2;
  const h = (area.bottom - area.top) / 2;
  const reach = Math.min(w / Math.max(Math.abs(dx), 1e-6), h / Math.max(Math.abs(dy), 1e-6));
  return { x: area.left + w + dx * reach, y: area.top + h + dy * reach };
}

export function isInside(point: { x: number; y: number }, area: Area): boolean {
  return point.x >= area.left && point.x <= area.right && point.y >= area.top && point.y <= area.bottom;
}

/** The first few that point clearly different ways. */
export function spreadOut<T extends { angle: number }>(hints: readonly T[], most: number, apart: number): T[] {
  const kept: T[] = [];
  for (const hint of hints) {
    if (kept.length === most) break;
    if (kept.every((k) => Math.abs(turnBetween(k.angle, hint.angle)) >= apart)) kept.push(hint);
  }
  return kept;
}
