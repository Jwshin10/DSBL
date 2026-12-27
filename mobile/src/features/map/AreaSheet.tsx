import { useRef, useState } from 'react';
import { ScrollView } from 'react-native';

import { tuning } from '@/core/tuning';
import type { PlaceView } from '@/services/unlockGate';
import { strings } from '@/strings';
import { Button, Sheet, space, T } from '@/ui';
import { formatDistance } from '@/ui/format';

/** The places behind a glow, without saying where exactly they are. */
export function AreaSheet({
  places, onClose, onPick,
}: { places: readonly PlaceView[]; onClose: () => void; onPick: (id: string) => void }) {
  const picked = useRef<string | null>(null);
  // Keeps its content while it slides away.
  const [shown, setShown] = useState(places);
  if (places.length > 0 && places !== shown) setShown(places);
  return (
    <Sheet
      visible={places.length > 0}
      onClose={onClose}
      onClosed={() => {
        if (picked.current) onPick(picked.current);
        picked.current = null;
      }}
    >
      <T variant="heading">{strings.map.around(shown.reduce((n, p) => n + p.memoryCount, 0))}</T>
      <T dim>{strings.map.aroundBody(formatDistance(tuning.viewRadius))}</T>
      <ScrollView style={{ maxHeight: 320 }} contentContainerStyle={{ gap: space.s }}>
        {shown.map((p) => (
          <Button
            key={p.id}
            label={`${p.name ?? strings.common.unnamedPlace} · ${strings.common.memories(p.memoryCount)}`}
            onPress={() => {
              picked.current = p.id;
              onClose();
            }}
          />
        ))}
      </ScrollView>
    </Sheet>
  );
}
