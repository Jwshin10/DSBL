import { tuning } from './tuning';

export type Flash = 'off' | 'auto' | 'on';

/** A photo's flash goes off, auto, on. A video's light is only off or on. */
export function nextFlash(flash: Flash, mode: 'photo' | 'video'): Flash {
  if (mode === 'video') return flash === 'off' ? 'on' : 'off';
  return flash === 'off' ? 'auto' : flash === 'auto' ? 'on' : 'off';
}

// The camera's zoom runs from 0 to 1 and magnifies by `range ** zoom`, so adding the same amount
// always magnifies by the same ratio.
const perRange = (times: number) => Math.log(times) / Math.log(tuning.cameraZoomRange);

/** The most the camera is zoomed, as its own 0 to 1. */
export const zoomLimit = perRange(tuning.cameraMaxZoom);

const clamp = (zoom: number) => Math.min(zoomLimit, Math.max(0, zoom));

/** The zoom after fingers have spread (`scale` above 1) or closed (below 1). */
export function zoomBy(zoom: number, scale: number): number {
  return scale > 0 ? clamp(zoom + perRange(scale)) : zoom;
}

const STEPS = 5;

/** One VoiceOver swipe up (1) or down (-1). */
export function zoomStep(zoom: number, direction: 1 | -1): number {
  const next = clamp(zoom + (direction * zoomLimit) / STEPS);
  // Rounding can leave a sliver that would still count as zoomed.
  return next < 1e-9 ? 0 : next;
}

/** How far along the zoom is, 0 to 100. */
export function zoomPercent(zoom: number): number {
  return Math.round((zoom / zoomLimit) * 100);
}
