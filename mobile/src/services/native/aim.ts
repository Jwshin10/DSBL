import * as Location from 'expo-location';
import { DeviceMotion } from 'expo-sensors';

import { cameraDirection, declinationFrom, rotationMatrix, type Matrix, type Rotation } from '@/core/aim';

export type AimReading = {
  matrix: Matrix;
  /** True minus magnetic north; null until the compass reports. */
  declination: number | null;
  /** Whether saved directions can be trusted right now. */
  reliable: boolean;
};

/** The matrix is worked out when first asked for: the capture camera only needs it at the shutter. */
class Reading implements AimReading {
  private made: Matrix | null = null;

  constructor(
    private readonly rotation: Rotation,
    readonly declination: number | null,
    readonly reliable: boolean,
  ) {}

  get matrix(): Matrix {
    return (this.made ??= rotationMatrix(this.rotation));
  }
}

/** iOS compass accuracy as Expo reports it: 3 is within 20°, 2 within 35°, below that is poor. */
const RELIABLE = 2;

export async function aimAvailable(): Promise<boolean> {
  try {
    if (!(await DeviceMotion.isAvailableAsync())) return false;
    const { granted } = await DeviceMotion.requestPermissionsAsync();
    return granted;
  } catch {
    return false;
  }
}

/** Follows where the camera points until the returned function is called. */
export function watchAim(listener: (reading: AimReading) => void): () => void {
  let declination: number | null = null;
  let reliable = false;
  let stopped = false;
  let heading: Location.LocationSubscription | null = null;

  DeviceMotion.setUpdateInterval(33);
  const motion = DeviceMotion.addListener(({ rotation }) => {
    if (rotation) listener(new Reading(rotation, declination, reliable));
  });
  Location.watchHeadingAsync((h) => {
    declination = declinationFrom(h.trueHeading, h.magHeading) ?? declination;
    reliable = declination !== null && h.accuracy >= RELIABLE;
  }).then(
    (subscription) => {
      if (stopped) subscription.remove();
      else heading = subscription;
    },
    // Without location permission there is no true north; cards use the arc instead.
    () => undefined,
  );
  return () => {
    stopped = true;
    motion.remove();
    heading?.remove();
  };
}

/** Direction the camera faces from true north, or null if the compass can't be trusted. */
export function trueHeading(reading: AimReading | null): number | null {
  if (!reading?.reliable || reading.declination === null) return null;
  const { heading, tilt } = cameraDirection(reading.matrix, reading.declination);
  // Pointing almost straight up or down has no meaningful direction.
  return Math.abs(tilt) > 75 ? null : heading;
}

/** Which way the phone's top edge points, from true north, and how far off that may be (degrees). */
export type HeadingReading = { heading: number; within: number };

/** What Expo's accuracy 1, 2 and 3 stand for. At 0 the direction means nothing. */
const WITHIN = [null, 50, 35, 20] as const;

/** Follows which way the phone points, for a map, until the returned function is called. */
export function watchHeading(listener: (reading: HeadingReading | null) => void): () => void {
  let stopped = false;
  let subscription: Location.LocationSubscription | null = null;
  Location.watchHeadingAsync(({ trueHeading: heading, accuracy }) => {
    if (stopped) return;
    const within = WITHIN[accuracy] ?? null;
    listener(heading < 0 || within === null ? null : { heading, within });
  }).then(
    (started) => {
      if (stopped) started.remove();
      else subscription = started;
    },
    // No compass or no permission: the map does without.
    () => undefined,
  );
  return () => {
    stopped = true;
    subscription?.remove();
  };
}
