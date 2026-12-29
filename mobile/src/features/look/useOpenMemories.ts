import { useMemo, useState } from 'react';

import { useGate } from '@/features/hooks';
import { gate } from '@/services/app';
import type { OpenMemory } from '@/services/unlockGate';

/**
 * Memories of every open place, nearest place first. Empty as soon as they lock. Once shown,
 * memories keep their order, so cards don't jump about as the user moves between two places.
 */
export function useOpenMemories(): OpenMemory[] {
  const snapshot = useGate();
  const next = useMemo(
    () => snapshot.places.filter((p) => p.open).flatMap((p) => (gate.isOpen(p.id) ? gate.memories(p.id) : [])),
    [snapshot],
  );
  const [shown, setShown] = useState(next);
  if (sameContent(shown, next)) return shown;
  const position = new Map(shown.map((m, i) => [m.id, i]));
  const ordered = [...next].sort(
    (a, b) => (position.get(a.id) ?? Infinity) - (position.get(b.id) ?? Infinity) || 0,
  );
  setShown(ordered);
  return ordered;
}

function sameContent(a: readonly OpenMemory[], b: readonly OpenMemory[]): boolean {
  if (a.length !== b.length) return false;
  const byID = new Map(b.map((m) => [m.id, m]));
  return a.every((m) => {
    const other = byID.get(m.id);
    return (
      other !== undefined && other.note === m.note && other.doodle === m.doodle && other.placeID === m.placeID
    );
  });
}
