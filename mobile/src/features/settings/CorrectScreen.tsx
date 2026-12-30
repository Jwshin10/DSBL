import { useState } from 'react';
import { Modal } from 'react-native';

import { useGate } from '@/features/hooks';
import { whileOpen } from '@/features/look/MemoryActions';
import { WhereStep } from '@/features/saving/WhereStep';
import { gate, moveMemories } from '@/services/app';
import type { Correctable } from '@/services/unlockGate';
import { strings } from '@/strings';
import { Button, Message, Screen, T } from '@/ui';
import { formatTime } from '@/ui/format';

/** Fixing a wrong pin within 24 hours of saving. Never shows what the memory is. */
export function CorrectScreen() {
  useGate();
  const [moving, setMoving] = useState<Correctable | null>(null);
  const items = gate.correctable();
  return (
    <Screen>
      <T dim>{strings.correct.body}</T>
      {items.length === 0 && <Message title={strings.correct.empty} />}
      {items.map((item) => (
        <Button
          key={item.ids[0]}
          icon="place"
          style={{ justifyContent: 'flex-start' }}
          label={[
            item.placeName ?? strings.common.unnamedPlace,
            strings.common.memories(item.ids.length),
            strings.correct.savedAt(formatTime(item.savedAt)),
          ].join(' · ')}
          onPress={() => setMoving(item)}
        />
      ))}
      <Modal visible={moving !== null} animationType="slide" onRequestClose={() => setMoving(null)}>
        {moving && (
          <WhereStep
            title={strings.memory.moveTitle}
            start={moving.coordinate}
            onClose={() => setMoving(null)}
            onPick={(spot) => {
              setMoving(null);
              // The 24 hours can run out while the spot is being picked.
              whileOpen(() => moveMemories(moving.ids, spot), strings.correct.tooLateTitle, strings.correct.tooLate);
            }}
          />
        )}
      </Modal>
    </Screen>
  );
}
